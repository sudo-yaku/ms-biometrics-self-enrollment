import { TransformUtility } from "@udx-node/transform-decorators";
import { Body, Get, HeaderParam, HttpCode, JsonController, OnUndefined, Param, Post, UseBefore } from "routing-controllers";
import { BiometricsSelfEnrollmentResortAreaCodeEnum } from "../../enums/biometrics-self-enrollment-resort-area-code.enum";
import { TransformGroupEnum } from "../../enums/transform-groups.enum";
import { env } from "../../env";
import { logger } from "../../logger";
import { ResortAreaCodeMiddleware } from "../../middlewares/resort-area-code.middleware";
import { GuestBiometricEnrollmentRequestModel } from "../../models/api/biometric-self-enrollment-profile-operations/guest-biometric-enrollment.request.model";
import { GuestEnrollmentStatusResponseModel } from "../../models/api/biometric-self-enrollment-profile-operations/guest-enrollment-status.response.model";
import { GuestEnrollmentStatusAndEligibilityControllerModel } from "../../models/controller/biometric-self-enrollment-profile-operations/guest-enrollment-status-and-eligibility.controller.model";
import { RateLimitingUtility } from "../../utilities/rate-limiting.utility";
import { SignatureValidationUtility } from "../../utilities/signature-validation.utility";
import { GetGuestEnrollmentStatusAndEligibilityService } from "./get-guest-enrollment-status-and-eligibility.service";
import { SelfEnrollmentService } from "./self-enrollment.service";

@JsonController("/guests/:guestId")
export class BiometricSelfEnrollmentProfileOperationsController {
    /**
     * Derives enrollment status and eligibility of the given guest and the members of their travel party
     *
     * @param guestId guest id
     * @param resortAreaCode required `x-resort-area-code` header
     * @param timestamp timestamp ISO string
     * @param signature HMAC of `guestId` concatenated with `timestamp`
     * @returns enrollment status and eligibility data for the given guest and
     * potentially that of the other travel party members
     */
    @Get("/biometrics-self-enrollment-status")
    @UseBefore(ResortAreaCodeMiddleware)
    @HttpCode(200)
    public async getGuestEnrollmentStatus(
        @Param("guestId") guestId: string,
        @HeaderParam("x-resort-area-code", { required: true }) resortAreaCode: BiometricsSelfEnrollmentResortAreaCodeEnum,
        @HeaderParam("signature", { required: true }) signature: string,
        @HeaderParam("timestamp", { required: true }) timestamp: string
    ): Promise<GuestEnrollmentStatusResponseModel> {
        const operationId = "get_guest_enrollment_status";
        logger.info(`${operationId}: Entered`, { guestId, resortAreaCode }, operationId);

        // Throw 429 Too Many Requests if blocked by rate limit
        await RateLimitingUtility.rateLimitLastRequest(guestId);

        // if feature is enabled, throw 422 Unprocessable Content if signature
        // is invalid or timestamp is not recent enough
        SignatureValidationUtility.validateAuthenticityAndAge(guestId, timestamp, signature);

        const enrollmentStatusAndEligibility = await GetGuestEnrollmentStatusAndEligibilityService.deriveForGuestAndTravelParty(guestId, resortAreaCode);

        return TransformUtility.createModel(
            GuestEnrollmentStatusAndEligibilityControllerModel,
            enrollmentStatusAndEligibility,
            { groups: [TransformGroupEnum.FROM_LOGIC] }
        );
    }

    /**
     * Handles a Photo Validation self-enrollment request for a guest in the
     * travel party identified by the lead's `guestId`.
     *
     * POST /guests/{guest-id}/biometrics-self-enrollment
     *
     * @param guestId lead-travel-party-member's guest ID (required path param)
     * @param resortAreaCode `x-resort-area-code` (required header)
     * @param timestamp timestamp ISO string
     * @param signature HMAC of `guestId` concatenated with `timestamp`
     * @param requestBody base64, high-resolution `photo` (required/validated), travel party member id (optional)
     */
    @Post("/biometrics-self-enrollment")
    @UseBefore(ResortAreaCodeMiddleware)
    @OnUndefined(204)
    public async enrollGuest(
        @Param("guestId") guestId: string,
        @HeaderParam(
            "x-resort-area-code",
            { required: true }
        ) resortAreaCode: BiometricsSelfEnrollmentResortAreaCodeEnum,
        @HeaderParam("signature", { required: true }) signature: string,
        @HeaderParam("timestamp", { required: true }) timestamp: string,
        @Body({
            required: true,
            validate: true,
            options: { limit: env.base64HighResPhotoSizeLimit }
        }) requestBody: GuestBiometricEnrollmentRequestModel
    ): Promise<void> {
        const operationId = "enroll_guest";
        const memberId = requestBody.member_id;
        const isLeadTpm = !memberId;
        logger.info(`${operationId}: Entered`, { guestId, memberId, isLeadTpm }, operationId);

        // Throw 429 Too Many Requests if blocked by rate limit
        await RateLimitingUtility.rateLimitLastRequest(guestId);

        // if feature is enabled, throw 422 Unprocessable Content if signature
        // is invalid or timestamp is not recent enough
        SignatureValidationUtility.validateAuthenticityAndAge(guestId, timestamp, signature);

        await SelfEnrollmentService.submit(guestId, resortAreaCode, requestBody.photo, memberId);
    }
}
