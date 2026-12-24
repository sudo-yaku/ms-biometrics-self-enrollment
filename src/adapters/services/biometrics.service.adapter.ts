import { NotFoundHttpError } from "@udx-node/base-connector";
import { ErrorHandlingUtility } from "@udx-node/error-handling";
import {
    BiometricsResortAreaCode,
    GetBiometricProfileResponseModel,
    GetBiometricsOptOutResponseModel,
    MSBiometricsConnector
} from "@udx-node/ms-biometrics-connector";
import { ResortAreaUtility } from "@udx-node/resort-area-code";
import { BiometricsSelfEnrollmentResortAreaCodeEnum } from "../../enums/biometrics-self-enrollment-resort-area-code.enum";
import { env } from "../../env";
import { logger } from "../../logger";
import { CreateBiometricProfileServiceModel } from "../../models/adapters/services/create-biometric-profile.service.model";

/**
 * Service adapter for ms-biometrics
 */
export class BiometricsServiceAdapter {
    private static readonly biometricsConnector: MSBiometricsConnector = new MSBiometricsConnector({
        ...env.service.biometrics,
        logger
    });

    /**
     * Creates a biometric profile.
     *
     * @param createBiometricProfileRequest request body to create the biometric profile
     * @param resortAreaCode identifier for the resort
     */
    public static async createBiometricProfile(
        createBiometricProfileRequest: CreateBiometricProfileServiceModel,
        resortAreaCode: BiometricsSelfEnrollmentResortAreaCodeEnum
    ): Promise<void> {
        const operationId = "BiometricsServiceAdapter.createBiometricProfile";
        const { guest_id, biometric_identity_provider_type, templates } = createBiometricProfileRequest;
        const ivUser = guest_id;
        const templatesWithoutUris = [];

        for (const template of templates) {
            const { uri, ...withoutUri } = template;

            logger.debug(
                "Biometric profile template (known to likely be too large to log)",
                { template: { uri, ...withoutUri }, resortAreaCode },
                operationId
            );

            templatesWithoutUris.push(withoutUri);
        }

        const commonLogFields = {
            guest_id,
            biometric_identity_provider_type,
            templatesWithoutUris,
            ivUser,
            resortAreaCode
        };

        logger.info(`${operationId}: Entered`, commonLogFields, operationId);

        try {
            const convertedResortAreaCode = ResortAreaUtility.convert<BiometricsResortAreaCode>(BiometricsResortAreaCode, resortAreaCode);

            await this.biometricsConnector.createBiometricProfile(createBiometricProfileRequest, convertedResortAreaCode, ivUser, false);
        } catch (error) {
            throw ErrorHandlingUtility.logUdxError(
                error,
                "Failed to create biometric profile",
                operationId,
                { additionalFields: commonLogFields }
            );
        }
    }

    /**
     * Returns a biometric profile based on the resort area code and biometric profile id
     *
     * @param resortAreaCode The resort area code
     * @param biometricsProfileId The profile id to find
     * @param presignedUrl Whether the biometric profile should be returned with pre-signed URLs in place of the S3 image paths.
     * @returns Returns the specific biometric profile
     */
    public static async getBiometricProfileByProfileId(
        resortAreaCode: BiometricsSelfEnrollmentResortAreaCodeEnum,
        biometricsProfileId: string,
        presignedUrl?: boolean
    ): Promise<GetBiometricProfileResponseModel> {
        const operationId = "BiometricsServiceAdapter.getBiometricProfileByProfileId";
        logger.info(`${operationId}: Entered`, { biometricsProfileId, presignedUrl }, operationId);

        const convertedResortAreaCode = ResortAreaUtility.convert<BiometricsResortAreaCode>(BiometricsResortAreaCode, resortAreaCode);

        try {
            const response = await this.biometricsConnector.getBiometricProfileByProfileId(convertedResortAreaCode, biometricsProfileId, presignedUrl);
            return response.data;
        } catch (error) {
            throw ErrorHandlingUtility.logUdxError(
                error,
                "Failed to find the biometric profile for profile ID",
                operationId,
                { additionalFields: { biometricsProfileId, presignedUrl } }
            );
        }
    }

    /**
     * Returns the biometrics opt-out record for a guest, or null if no record exists (guest is not opted out).
     *
     * @param guestId The guest ID to check opt-out status for
     * @param resortAreaCode identifier for the resort
     * @returns The opt-out record if the guest has opted out, or null if the guest has not opted out
     */
    public static async getGuestBiometricsOptOut(
        guestId: string,
        resortAreaCode: BiometricsSelfEnrollmentResortAreaCodeEnum
    ): Promise<GetBiometricsOptOutResponseModel | null> {
        const operationId = "BiometricsServiceAdapter.getGuestBiometricsOptOut";
        logger.info(`${operationId}: Entered`, { guestId }, operationId);

        const convertedResortAreaCode = ResortAreaUtility.convert<BiometricsResortAreaCode>(BiometricsResortAreaCode, resortAreaCode);

        try {
            const response = await this.biometricsConnector.getGuestBiometricsOptOut(guestId, convertedResortAreaCode);
            return response.data;
        } catch (error) {
            if (ErrorHandlingUtility.isUdxError(error, NotFoundHttpError)) {
                return null;
            }

            throw ErrorHandlingUtility.logUdxError(
                error,
                "Failed to retrieve biometrics opt-out record",
                operationId,
                { additionalFields: { guestId } }
            );
        }
    }

    /**
     * Returns a biometric profile based on the guest ID
     *
     * @param resortAreaCode The resort area code
     * @param guestId The guest ID used to query the biometric profile
     * @param ifNoneMatch The If-None-Match header
     * @param presignedUrl Whether the biometric profile should be returned with pre-signed URLs in place of the S3 image paths.
     * @returns Promise<ConnectorResponseModel<GetBiometricProfileResponseModel>> Service Connector Response
     */
    public static async getBiometricProfileByGuestId(
        resortAreaCode: BiometricsSelfEnrollmentResortAreaCodeEnum,
        guestId: string,
        ifNoneMatch?: string,
        presignedUrl?: boolean
    ): Promise<GetBiometricProfileResponseModel> {
        const operationId = "BiometricsServiceAdapter.getBiometricProfileByGuestId";
        logger.info(`${operationId}: Entered`, { guestId, ifNoneMatch, presignedUrl }, operationId);

        const convertedResortAreaCode = ResortAreaUtility.convert<BiometricsResortAreaCode>(BiometricsResortAreaCode, resortAreaCode);

        try {
            const response = await this.biometricsConnector.getBiometricProfileByGuestId(convertedResortAreaCode, guestId, ifNoneMatch, presignedUrl);
            return response.data;
        } catch (error) {
            throw ErrorHandlingUtility.logUdxError(
                error,
                "Failed to find a biometric profile for guest ID",
                operationId,
                { additionalFields: { guestId, ifNoneMatch, presignedUrl } }
            );
        }
    }
}

