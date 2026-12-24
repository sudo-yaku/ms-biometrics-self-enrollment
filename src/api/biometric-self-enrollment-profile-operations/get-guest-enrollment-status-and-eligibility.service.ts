import { NotFoundHttpError } from "@udx-node/base-connector";
import { ErrorHandlingUtility } from "@udx-node/error-handling";
import {
    EntitlementSearchQueryParamsRequestModel,
    GetEntitlementResponseModel
} from "@udx-node/ms-resort-tickets-connector";
import { TravelPartyMemberResponseModel } from "@udx-node/ms-travel-party-members-connector";
import { NotFoundRedisError } from "@udx-node/redis-connector";
import { TransformUtility } from "@udx-node/transform-decorators";
import { DateTime } from "luxon";
import { EnrollmentStatusRedisAdapter } from "../../adapters/redis/enrollment-status.redis.adapter";
import { BiometricsServiceAdapter } from "../../adapters/services/biometrics.service.adapter";
import { ResortTicketsServiceAdapter } from "../../adapters/services/resort-tickets.service.adapter";
import { TravelPartyMembersServiceAdapter } from "../../adapters/services/travel-party-members.service.adapter";
import { BiometricsSelfEnrollmentResortAreaCodeEnum } from "../../enums/biometrics-self-enrollment-resort-area-code.enum";
import { GuestEnrollmentStatusEnum } from "../../enums/guest-enrollment-status.enum";
import { TransformGroupEnum } from "../../enums/transform-groups.enum";
import { env } from "../../env";
import { logger } from "../../logger";
import { GuestEnrollmentStatusRedisModel } from "../../models/adapters/redis/guest-enrollment-status.redis.model";
import { EnrollmentEligibilityLogicModel } from "../../models/logic/enrollment-eligibility.logic.model";
import { EnrollmentStatusAndEligibilityLogicModel } from "../../models/logic/enrollment-status-and-eligibility.logic.model";
import { EnrollmentStatusLogicModel } from "../../models/logic/enrollment-status.logic.model";
import { GuestEnrollmentStatusAndEligibilityLogicModel } from "../../models/logic/guest-enrollment-status-and-eligibility.logic.model";

export class GetGuestEnrollmentStatusAndEligibilityService {
    /**
     * Get enrollment status and eligibility data for guest and travel party
     *
     * @param leadTpmGuestId guest ID of the lead travel party member
     * @param resortAreaCode identifier for the resort
     * @returns enrollment eligibility data for guest and travel party
     */
    public static async deriveForGuestAndTravelParty(
        leadTpmGuestId: string,
        resortAreaCode: BiometricsSelfEnrollmentResortAreaCodeEnum
    ): Promise<GuestEnrollmentStatusAndEligibilityLogicModel> {
        const operationId = "GetGuestEnrollmentStatusService.deriveForGuestAndTravelParty";

        logger.info(`${operationId}: Entered`, { leadTpmGuestId }, operationId);

        const leadTpmStatusAndEligibility = await GetGuestEnrollmentStatusAndEligibilityService.deriveStatusAndEligibility(leadTpmGuestId, resortAreaCode);

        if (!leadTpmStatusAndEligibility.inEnrollmentWindow) {
            void (async (): Promise<void> => {
                try {
                    await EnrollmentStatusRedisAdapter.deleteByGuestId(leadTpmGuestId);
                } catch (error) {
                    ErrorHandlingUtility.logUdxError(
                        error,
                        "Failed to delete cached status of guest without entitlements or not in enrollment window",
                        operationId,
                        { additionalFields: { leadTpmStatusAndEligibility } }
                    );
                }
            })();

            const leadTpmGuestEnrollmentStatusAndEligibility = TransformUtility.createModel(GuestEnrollmentStatusAndEligibilityLogicModel, {
                ...leadTpmStatusAndEligibility
            }, { groups: [TransformGroupEnum.FROM_TRAVEL_PARTY_ENROLLMENT_STATUS_AND_ELIGIBILITY] });

            logger.info("Lead travel party member has no entitlements or is not in enrollment window", {
                leadTpmGuestEnrollmentStatusAndEligibility,
                leadTpmGuestId
            }, operationId);

            // exclude travel-party data because the front end will not use it
            // when lead TPM has no entitlements or is not in enrollment window
            return leadTpmGuestEnrollmentStatusAndEligibility;
        }

        // throws for server/network errors and empty results (should at least be a travel party of one with guestId)
        const travelPartyMembers = await TravelPartyMembersServiceAdapter.getTravelPartyByGuestId(leadTpmGuestId);
        const travelParty = [] as EnrollmentStatusAndEligibilityLogicModel[];
        let tpmInEnrollmentWindowCount = 1;

        for (const travelPartyMember of travelPartyMembers) {
            const memberId = travelPartyMember.member_id;

            // the given guest will always be in the travel party, which may
            // consist of the guest as the sole member if they are not lead TPM
            if (memberId === leadTpmGuestId) {
                /* istanbul ignore if: conditional logging */
                if (travelParty.length === 1) {
                    logger.debug("One is the loneliest number", { leadTpmGuestId }, operationId);
                }

                leadTpmStatusAndEligibility.firstName = travelPartyMember.contact.first;
                leadTpmStatusAndEligibility.lastName = travelPartyMember.contact.last;

                continue;
            }

            const tpmEnrollmentStatusAndEligibility = await GetGuestEnrollmentStatusAndEligibilityService.deriveStatusAndEligibility(
                leadTpmGuestId,
                resortAreaCode,
                travelPartyMember
            );

            /* istanbul ignore if: conditional logging */
            if (tpmEnrollmentStatusAndEligibility.inEnrollmentWindow) {
                tpmInEnrollmentWindowCount++;
            }

            travelParty.push(tpmEnrollmentStatusAndEligibility);
        }

        const guestEnrollmentStatusAndEligibility = TransformUtility.createModel(GuestEnrollmentStatusAndEligibilityLogicModel, {
            ...leadTpmStatusAndEligibility,
            travelParty
        }, { groups: [TransformGroupEnum.FROM_TRAVEL_PARTY_ENROLLMENT_STATUS_AND_ELIGIBILITY] });

        void (async (): Promise<void> => {
            try {
                await GetGuestEnrollmentStatusAndEligibilityService.cacheEnrollmentStatus(guestEnrollmentStatusAndEligibility);
            } catch (error) {
                ErrorHandlingUtility.logUdxError(
                    error,
                    "Failed to cache latest, derived status",
                    operationId,
                    { additionalFields: { leadTpmGuestId, guestEnrollmentStatusAndEligibility } }
                );
            }
        })();

        logger.info(`${operationId}: Exited`, {
            guestEnrollmentStatusAndEligibility,
            leadTpmGuestId,
            tpmInEnrollmentWindowCount,
            tpmCount: travelPartyMembers.length
        }, operationId);

        return guestEnrollmentStatusAndEligibility;
    }

    /**
     * Get enrollment eligibility data per guest or travel party member from ms-biometrics or ms-resort-tickets
     *
     * @param leadTpmGuestId guest ID of the lead travel party member
     * @param resortAreaCode identifier for the resort
     * @param travelPartyMember data for travel party member whose status and
     * eligibility is being derived instead of the lead TPM if that's the case
     * @returns enrollment status and eligibility data for the lead TPM or
     * `travelPartyMember` if given
     */
    private static async deriveStatusAndEligibility(
        leadTpmGuestId: string,
        resortAreaCode: BiometricsSelfEnrollmentResortAreaCodeEnum,
        travelPartyMember?: TravelPartyMemberResponseModel
    ): Promise<EnrollmentStatusAndEligibilityLogicModel> {
        const operationId = "GetGuestEnrollmentStatusService.deriveStatusAndEligibility";
        const isLeadTpm = !travelPartyMember;
        const guestOrMemberId = isLeadTpm ? leadTpmGuestId : travelPartyMember.member_id;
        const commonLogFields = { leadTpmGuestId, travelPartyMember, isLeadTpm, guestOrMemberId };

        logger.info(`${operationId}: Entered`, commonLogFields, operationId);

        const enrollmentStatus = await GetGuestEnrollmentStatusAndEligibilityService.deriveStatus(leadTpmGuestId, resortAreaCode, travelPartyMember?.member_id);
        const enrollmentEligibility = await GetGuestEnrollmentStatusAndEligibilityService.deriveEligibility(guestOrMemberId, resortAreaCode, travelPartyMember);

        logger.debug("Enrollment status and eligibility", {
            ...commonLogFields, enrollmentStatus, enrollmentEligibility
        }, operationId);

        const enrollmentStatusAndEligibility = TransformUtility.createModel(
            EnrollmentStatusAndEligibilityLogicModel,
            {
                guestOrMemberId,
                enrollmentStatus,
                enrollmentEligibility: enrollmentEligibility ?? {}
            },
            { groups: [TransformGroupEnum.FROM_ENROLLMENT_STATUS_AND_ELIGIBILITY] }
        );

        logger.info(`${operationId}: Exited`, { ...commonLogFields, enrollmentStatusAndEligibility }, operationId);

        return enrollmentStatusAndEligibility;
    }

    /**
     * Derives the enrollment status of the given guest or travel party member
     * based on the presence of a biometrics profile ID from ms-biometrics. If
     * one is present, status is ENROLLED. Otherwise, use the cached status
     * that may be PENDING. If not cached, use the default status UNENROLLED.
     *
     * @param leadTpmGuestId guest ID of the lead travel party member
     * @param resortAreaCode identifier for the resort
     * @param memberId travel party member ID (their guest ID)
     * @returns enrollment status and biometrics profile ID if it exists
     */
    private static async deriveStatus(
        leadTpmGuestId: string,
        resortAreaCode: BiometricsSelfEnrollmentResortAreaCodeEnum,
        memberId?: string
    ): Promise<EnrollmentStatusLogicModel> {
        const operationId = "GetGuestEnrollmentStatusService.deriveStatus";
        const isLeadTpm = !memberId;
        const commonLogFields = { leadTpmGuestId, memberId, isLeadTpm };

        logger.info(`${operationId}: Entered`, commonLogFields, operationId);

        let status = GuestEnrollmentStatusEnum.UNENROLLED;
        let biometricsProfileId: string | undefined;

        try {
            // Throws for server/network errors, not modified, and empty results.
            const biometricsProfile = await BiometricsServiceAdapter.getBiometricProfileByGuestId(resortAreaCode, memberId ?? leadTpmGuestId);

            status = GuestEnrollmentStatusEnum.ENROLLED;
            biometricsProfileId = biometricsProfile.id;

            logger.info("Enrollment status is ENROLLED because biometrics profile ID found", {
                ...commonLogFields, biometricsProfileId
            }, operationId);
        } catch (error) {
            // throw error unless it is a "not found" error
            if (!ErrorHandlingUtility.isUdxError(error, NotFoundHttpError)) {
                // Should never be NOT MODIFIED because we aren't sending If-None-Match to ms-biometrics.
                throw ErrorHandlingUtility.logUdxError(
                    error,
                    "Failed to retrieve biometrics profile",
                    operationId,
                    { additionalFields: commonLogFields }
                );
            }

            logger.info(
                "Enrollment status is not ENROLLED because no biometrics profile ID found",
                commonLogFields,
                operationId
            );
        }

        let cachedStatus;

        if (status !== GuestEnrollmentStatusEnum.ENROLLED) {
            try {
                cachedStatus = await EnrollmentStatusRedisAdapter.getIndividualStatus(leadTpmGuestId, memberId);

                /* istanbul ignore else: conditional logging */
                if (cachedStatus) {
                    status = cachedStatus;

                    logger.info(
                        "Using cached enrollment status",
                        { ...commonLogFields, cachedStatus },
                        operationId
                    );
                } else {
                    logger.info(
                        "Defaulting to UNENROLLED because enrollment status is not cached",
                        { ...commonLogFields, cachedStatus },
                        operationId
                    );
                }
            } catch (error) {
                if (ErrorHandlingUtility.isUdxError(error, NotFoundRedisError)) {
                    logger.debug("Ignoring NotFoundRedisError from attempting to get cached enrollment status", commonLogFields, operationId);
                } else {
                    throw error;
                }
            }
        }

        const result = TransformUtility.createModel(EnrollmentStatusLogicModel, {
            status,
            biometricsProfileId
        }, { groups: [TransformGroupEnum.FROM_ENROLLMENT_STATUS] });

        logger.info(`${operationId}: Exited`, { ...commonLogFields, result, cachedStatus }, operationId);

        return result;
    }

    /**
     * Derives the enrollment eligibility data of the given guest or travel
     * party member based on the entitlement from ms-resort-tickets that puts
     * them in the enrollment window or is the nearest valid (i.e., future or
     * not expired) entitlement.
     *
     * @param guestOrMemberId ID of guest whose entitlements are being examined
     * @param resortAreaCode identifier for the resort
     * @param travelPartyMember data for travel party member whose status and
     * eligibility is being derived instead of the lead TPM if that's the case
     * @returns enrollment eligibility data or null if no (valid) entitlements
     */
    private static async deriveEligibility(
        guestOrMemberId: string,
        resortAreaCode: BiometricsSelfEnrollmentResortAreaCodeEnum,
        travelPartyMember?: TravelPartyMemberResponseModel
    ): Promise<EnrollmentEligibilityLogicModel | null> {
        const operationId = "GetGuestEnrollmentStatusService.deriveEligibility";
        const isLeadTpm = !travelPartyMember;
        const commonLogFields = { guestOrMemberId, travelPartyMember, isLeadTpm };

        logger.info(`${operationId}: Entered`, commonLogFields, operationId);

        const searchParams: EntitlementSearchQueryParamsRequestModel = {
            "guest-id": guestOrMemberId
        };

        // Only throws for server/network errors. Supposed to be empty array for NOT FOUND
        const entitlements = await ResortTicketsServiceAdapter.searchTickets(resortAreaCode, searchParams);

        if (!entitlements.length) {
            logger.info("No entitlements found", commonLogFields, operationId);

            return null;
        }

        entitlements.sort(GetGuestEnrollmentStatusAndEligibilityService.sortEntitlementsByEarliestValidFromDateTime);

        let nearestValidEntitlement = null;
        let inEnrollmentWindow = false;
        let entitlement: GetEntitlementResponseModel | null = null;

        for (const sortedEntitlement of entitlements) {
            const validFromDateTime = DateTime.fromISO(sortedEntitlement?.validity?.valid_from_datetime ?? "");
            const validThroughDateTime = DateTime.fromISO(sortedEntitlement?.validity?.valid_through_datetime ?? "");
            const validFromDateTimeIsValid = validFromDateTime.isValid;
            const validThroughDateTimeIsValid = validThroughDateTime.isValid;

            if (!validFromDateTimeIsValid || !validThroughDateTimeIsValid) {
                logger.debug("Skipping entitlement with invalid date-time(s)", {
                    ...commonLogFields, entitlement: sortedEntitlement, validFromDateTimeIsValid, validThroughDateTimeIsValid
                }, operationId);

                continue;
            }

            const entitlementIsUpcoming = validFromDateTime.diffNow().milliseconds > 0;
            const entitlementHasNotExpired = validThroughDateTime.diffNow().milliseconds > 0;
            const entitlementIsValid = entitlementIsUpcoming || entitlementHasNotExpired;

            if (!entitlementIsValid) {
                logger.debug("Entitlement has expired", {
                    ...commonLogFields, entitlement: sortedEntitlement, entitlementIsUpcoming, entitlementHasNotExpired
                }, operationId);

                continue;
            }

            if (!nearestValidEntitlement) {
                nearestValidEntitlement = sortedEntitlement;
            }

            inEnrollmentWindow = GetGuestEnrollmentStatusAndEligibilityService.isInEnrollmentWindow(validFromDateTime, validThroughDateTime);

            if (inEnrollmentWindow) {
                entitlement = sortedEntitlement;

                logger.info("In enrollment window", { ...commonLogFields, entitlement }, operationId);

                break;
            }
        }

        if (!inEnrollmentWindow) {
            entitlement = nearestValidEntitlement;

            /* istanbul ignore if: conditional logging */
            if (entitlement) {
                logger.info("Not in enrollment window, using nearest valid entitlement", { ...commonLogFields, nearestValidEntitlement }, operationId);
            }
        }

        if (!entitlement) {
            logger.info("No valid entitlements found", commonLogFields, operationId);

            return null;
        }

        const entitlementStartDateTime = DateTime.fromISO(entitlement.validity!.valid_from_datetime!);
        const enrollmentWindowStartDateTime = entitlementStartDateTime.minus({ hours: env.enrollmentWindowLeadUpHours });
        const enrollmentWindowStartDateTimeIso = enrollmentWindowStartDateTime.toISO();

        const enrollmentEligibility = TransformUtility.createModel(
            EnrollmentEligibilityLogicModel,
            {
                entitlement,
                enrollmentWindowStartDateTimeIso,
                inEnrollmentWindow,
                travelPartyMember
            },
            { groups: [TransformGroupEnum.FROM_ENROLLMENT_ELIGIBILITY] }
        );

        logger.info(`${operationId}: Exited`, { ...commonLogFields, enrollmentEligibility }, operationId);

        return enrollmentEligibility;
    }

    /**
     * Compares entitlements to sort by earliest valid-from date-time.
     *
     * @param a entitlement to compare
     * @param b entitlement to compare
     * @returns negative number: a before b; positive number: a after b; NaN: no change
     */
    private static sortEntitlementsByEarliestValidFromDateTime(
        this: void,
        a: GetEntitlementResponseModel,
        b: GetEntitlementResponseModel
    ): number {
        const validFromDateTimeA = DateTime.fromISO(a.validity?.valid_from_datetime ?? "");
        const validFromDateTimeB = DateTime.fromISO(b.validity?.valid_from_datetime ?? "");
        const aBeforeB = -1;
        const aAfterB = 1;
        const noChange = NaN;

        if (!validFromDateTimeA.isValid || !validFromDateTimeB.isValid) {
            if (validFromDateTimeB.isValid) {
                return aAfterB;
            } else if (validFromDateTimeA.isValid) {
                return aBeforeB;
            }

            return noChange;
        }

        if (validFromDateTimeA > validFromDateTimeB) {
            return aAfterB;
        } else if (validFromDateTimeA < validFromDateTimeB) {
            return aBeforeB;
        }

        return noChange;
    }

    /**
     * Determines whether the current time is on or after the configured number
     * of hours before `validFromDateTime` and before `validThroughDateTime`.
     *
     * @param validFromDateTime entitlement's valid-from date-time known to be a valid `luxon.DatTime`
     * @param validThroughDateTime entitlement's valid-through date-time known to be a valid `luxon.DatTime`
     * @returns whether the current time is within the enrollment window
     */
    private static isInEnrollmentWindow(
        this: void,
        validFromDateTime: DateTime<true>,
        validThroughDateTime: DateTime<true>
    ): boolean {
        const enrollmentWindowHasStarted = validFromDateTime.diffNow("hours").hours <= env.enrollmentWindowLeadUpHours;
        const enrollmentWindowHasNotEnded = DateTime.now() < validThroughDateTime;

        return enrollmentWindowHasStarted && enrollmentWindowHasNotEnded;
    }

    /**
     * Caches enrollment status for lead TPM and any travel party members.
     *
     * @param guestEnrollmentStatusAndEligibility latest-derived enrollment
     * status and eligibility data for guest and travel party
     */
    private static async cacheEnrollmentStatus(
        guestEnrollmentStatusAndEligibility: GuestEnrollmentStatusAndEligibilityLogicModel
    ): Promise<void> {
        const operationId = "GetGuestEnrollmentStatusAndEligibilityService.cacheEnrollmentStatus";

        logger.info(`${operationId}: Entered`, { guestEnrollmentStatusAndEligibility }, operationId);

        const enrollmentStatus = TransformUtility.createModel(GuestEnrollmentStatusRedisModel,
            guestEnrollmentStatusAndEligibility,
            { groups: [TransformGroupEnum.FROM_LOGIC] }
        );
        const millisecondsUntilEnrollmentWindowEnds = DateTime.fromISO(
            guestEnrollmentStatusAndEligibility.enrollmentWindowEndDateTimeIso
                ?? /* istanbul ignore next: resulting NaN handled in `setByGuestId` */ ""
        ).diffNow().milliseconds;

        await EnrollmentStatusRedisAdapter.setByGuestId(
            guestEnrollmentStatusAndEligibility.guestId,
            enrollmentStatus,
            millisecondsUntilEnrollmentWindowEnds
        );
    }
}
