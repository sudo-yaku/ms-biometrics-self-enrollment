import { ErrorHandlingUtility } from "@udx-node/error-handling";
import { TransformUtility } from "@udx-node/transform-decorators";
import { DateTime } from "luxon";
import { BiometricsAmqpAdapter } from "../../adapters/amqp/biometrics.amqp.adapter";
import { ImageS3Adapter } from "../../adapters/aws/image.s3.adapter";
import { EnrollmentStatusRedisAdapter } from "../../adapters/redis/enrollment-status.redis.adapter";
import { BiometricsServiceAdapter } from "../../adapters/services/biometrics.service.adapter";
import { BiometricsSelfEnrollmentResortAreaCodeEnum } from "../../enums/biometrics-self-enrollment-resort-area-code.enum";
import { GuestEnrollmentStatusEnum } from "../../enums/guest-enrollment-status.enum";
import { TransformGroupEnum } from "../../enums/transform-groups.enum";
import { env } from "../../env";
import { EnrollmentSubmissionFailureError } from "../../errors/enrollment-submission-failure.error";
import { IneligibleForEnrollmentError } from "../../errors/ineligible-for-enrollment.error";
import { TravelPartyMemberNotFoundError } from "../../errors/travel-party-member-not-found.error";
import { logger } from "../../logger";
import { EnrollmentStatusAndEligibilityLogicModel } from "../../models/logic/enrollment-status-and-eligibility.logic.model";
import { SelfEnrollmentMessageModel } from "../../models/messages/self-enrollment.message.model";
import { ImageS3KeyUtility } from "../../utilities/image-s3-key.utility";
import { GetGuestEnrollmentStatusAndEligibilityService } from "./get-guest-enrollment-status-and-eligibility.service";

export class SelfEnrollmentService {
    /**
     * Submits a Photo Validation self-enrollment message to be processed by
     * `proc-biometrics-self-enrollment` for a guest/travel party member.
     *
     * @param leadTpmGuestId lead-travel-party-member's guest ID
     * @param resortAreaCode identifier for the resort
     * @param base64HighResPhoto base64, high resolution photo of enrollee
     * @param memberId non-lead-travel-party-member's guest ID
     */
    public static async submit(
        leadTpmGuestId: string,
        resortAreaCode: BiometricsSelfEnrollmentResortAreaCodeEnum,
        base64HighResPhoto: string,
        memberId?: string
    ): Promise<void> {
        const operationId = "SelfEnrollmentService.submit";
        const enrolleeIsLeadTpm = !memberId;
        const commonLogFields: Record<string, any> = { leadTpmGuestId, memberId, enrolleeIsLeadTpm };
        logger.info(`${operationId}: Entered`, commonLogFields, operationId);

        const travelPartyEnrollmentDataToBeMutated =
            await GetGuestEnrollmentStatusAndEligibilityService.deriveForGuestAndTravelParty(leadTpmGuestId, resortAreaCode);
        // type assertion necessary in case enrollee is a travel party member, which will not have `travelParty`
        let guestEnrollmentDataToBeMutated = travelPartyEnrollmentDataToBeMutated as EnrollmentStatusAndEligibilityLogicModel;

        const { travelParty, ...leadTpmEnrollmentDataLogFields } = travelPartyEnrollmentDataToBeMutated;
        let enrollmentDataLogFields = leadTpmEnrollmentDataLogFields;

        if (enrolleeIsLeadTpm) {
            logger.info("Enrollee is the lead travel party member", {
                leadTpmGuestId,
                memberId,
                leadTpmEnrollmentData: leadTpmEnrollmentDataLogFields
            }, operationId);
        } else {
            const tpmEnrollmentData = travelParty.find(({ guestId: tpmGuestId }) => tpmGuestId === memberId);

            if (!tpmEnrollmentData) {
                throw ErrorHandlingUtility.logUdxError(
                    new TravelPartyMemberNotFoundError(memberId, leadTpmGuestId),
                    "Enrollee not found in travel party",
                    operationId,
                    { additionalFields: { leadTpmGuestId, memberId } }
                );
            }

            logger.info("Found enrollee in travel party", {
                leadTpmGuestId, memberId, tpmEnrollmentData
            }, operationId);

            guestEnrollmentDataToBeMutated = tpmEnrollmentData;
            enrollmentDataLogFields = tpmEnrollmentData;
        }

        const enrolleeGuestId = guestEnrollmentDataToBeMutated.guestId;

        const biometricsOptOutRecord = await BiometricsServiceAdapter.getGuestBiometricsOptOut(enrolleeGuestId, resortAreaCode);

        if (biometricsOptOutRecord) {
            throw ErrorHandlingUtility.logUdxError(
                new IneligibleForEnrollmentError(enrolleeGuestId, "Guest has opted out of biometrics"),
                "Guest has opted out of biometrics",
                operationId,
                { additionalFields: { ...commonLogFields, enrollmentData: enrollmentDataLogFields } }
            );
        }

        let ineligibleReason = "";

        if (!guestEnrollmentDataToBeMutated.inEnrollmentWindow) {
            ineligibleReason = "Not in self-enrollment window";
        } else if (guestEnrollmentDataToBeMutated.status !== GuestEnrollmentStatusEnum.UNENROLLED) {
            switch (guestEnrollmentDataToBeMutated.status) {
                case GuestEnrollmentStatusEnum.PENDING:
                    ineligibleReason = "Previous self-enrollment pending";
                    break;
                case GuestEnrollmentStatusEnum.ENROLLED:
                    ineligibleReason = "Already enrolled";
                    break;
                default:
                    ineligibleReason = "Unable to validate eligibility due to unrecognized self-enrollment status";
            }
        } else if (guestEnrollmentDataToBeMutated.biometricsProfileId) {
            ineligibleReason = "Already enrolled despite stale self-enrollment status";
        }

        if (ineligibleReason) {
            throw ErrorHandlingUtility.logUdxError(
                new IneligibleForEnrollmentError(enrolleeGuestId, ineligibleReason),
                ineligibleReason,
                operationId,
                { additionalFields: { ...commonLogFields, enrollmentData: enrollmentDataLogFields } }
            );
        }

        const entitlementValidFromDateTime = DateTime.fromISO(guestEnrollmentDataToBeMutated.entitlementValidFromDateTimeIso!);
        const enrollmentPriorityLeadUpHours = env.enrollmentPriorityLeadUpHours;
        const hoursUntilEntitlementValidFromDateTime = entitlementValidFromDateTime.diffNow("hours").hours;
        const enrollmentMustBeGivenPriority = hoursUntilEntitlementValidFromDateTime <= enrollmentPriorityLeadUpHours;

        Object.assign(commonLogFields, {
            enrollmentMustBeGivenPriority,
            entitlementValidFromDateTimeIso: enrollmentDataLogFields.entitlementValidFromDateTimeIso,
            hoursUntilEntitlementValidFromDateTime,
            enrollmentPriorityLeadUpHours
        });

        // Upload images to S3 buckets.
        const imageS3Key = ImageS3KeyUtility.deriveImageS3Key(enrolleeGuestId);
        await ImageS3Adapter.uploadHighResImage(base64HighResPhoto, imageS3Key);

        /* istanbul ignore next: conditional logging */
        if (enrollmentMustBeGivenPriority) {
            logger.info("Priority will be given to this self enrollment", commonLogFields, operationId);
        } else {
            logger.info("Self-enrollment message will be put in regular queue", commonLogFields, operationId);
        }

        try {
            const message = TransformUtility.createModel(SelfEnrollmentMessageModel, {
                leadTpmGuestId,
                enrolleeGuestId,
                imageS3Key
            }, { groups: [TransformGroupEnum.FROM_LOGIC] });

            await BiometricsAmqpAdapter.publishToExchange(message, enrollmentMustBeGivenPriority);
        } catch (error) {
            throw ErrorHandlingUtility.logUdxError(
                new EnrollmentSubmissionFailureError(enrolleeGuestId, error),
                "Failed to queue self enrollment",
                operationId,
                { additionalFields: { ...commonLogFields, enrollmentData: enrollmentDataLogFields } }
            );
        }

        // mutate enrollee's status to be cached
        guestEnrollmentDataToBeMutated.status = GuestEnrollmentStatusEnum.PENDING;

        commonLogFields.enrollmentData = enrollmentDataLogFields;

        let enrollmentStatusWasUpdatedInCache = true;

        try {
            await EnrollmentStatusRedisAdapter.setByGuestId(leadTpmGuestId, travelPartyEnrollmentDataToBeMutated);
        } catch (error) {
            enrollmentStatusWasUpdatedInCache = false;

            ErrorHandlingUtility.logUdxError(
                error,
                "Ignoring failure to update self-enrollment status to PENDING",
                operationId,
                { additionalFields: commonLogFields }
            );
        }

        commonLogFields.enrollmentStatusWasUpdatedInCache = enrollmentStatusWasUpdatedInCache;

        /* istanbul ignore next: conditional logging */
        if (enrollmentMustBeGivenPriority) {
            logger.info("Priority self enrollment submitted", commonLogFields, operationId);
        } else {
            logger.info("Regular self enrollment submitted", commonLogFields, operationId);
        }
    }
}
