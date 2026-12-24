import { ErrorHandlingUtility } from "@udx-node/error-handling";
import { RedisConnector, RedisDataTypeEnum } from "@udx-node/redis-connector";
import { GuestEnrollmentStatusEnum } from "../../enums/guest-enrollment-status.enum";
import { env } from "../../env";
import { logger } from "../../logger";
import { GuestEnrollmentStatusRedisModel } from "../../models/adapters/redis/guest-enrollment-status.redis.model";

export class EnrollmentStatusRedisAdapter {
    private static connector = new RedisConnector<GuestEnrollmentStatusRedisModel>({
        logger,
        instanceCorrelationId: env.apiCorrelationId,
        ...env.redis.biometricsSelfEnrollment,
        classType: GuestEnrollmentStatusRedisModel
    });

    /**
     * Get the status cache for the given guest ID, or null if not cached.
     *
     * @param guestId identifier for the guest
     * @returns if cached, status document; otherwise, null
     */
    public static async getByGuestId(guestId: string): Promise<GuestEnrollmentStatusRedisModel | null> {
        const operationId = "EnrollmentStatusRedisAdapter.getByGuestId";
        logger.info(`${operationId}: Entered`, { guestId }, operationId);

        try {
            const value = await this.connector.get(guestId, RedisDataTypeEnum.JSON);
            const ret = value || null;

            logger.info(`${operationId}: Exited`, { guestId, value, ret }, operationId);

            return ret;
        } catch (error) {
            throw ErrorHandlingUtility.logUdxError(error, "Failed to get cached status for guest ID", operationId, {
                additionalFields: { guestId }
            });
        }
    }

    /**
     * Gets the individual status for the given guest ID or member ID.
     *
     * @param leadTpmGuestId identifier for the guest
     * @param memberId identifier for the guest
     * @returns status or null
     */
    public static async getIndividualStatus(leadTpmGuestId: string, memberId?: string): Promise<GuestEnrollmentStatusEnum | null> {
        const operationId = "EnrollmentStatusRedisAdapter.getIndividualStatus";
        logger.info(`${operationId}: Entered`, { leadTpmGuestId, memberId }, operationId);

        try {
            const cachedStatus = await this.getByGuestId(leadTpmGuestId);
            let status = null;

            if (cachedStatus) {
                if (memberId) {
                    const tpmCachedStatus = cachedStatus.travelParty.find((tpm) => tpm.guestId === memberId);

                    if (tpmCachedStatus) {
                        status = tpmCachedStatus.status;
                    }
                } else {
                    status = cachedStatus.status;
                }
            }

            logger.info(`${operationId}: Exited`, { leadTpmGuestId, memberId, status }, operationId);

            return status;
        } catch (error) {
            throw ErrorHandlingUtility.logUdxError(error, "Failed to get individual status", operationId, {
                additionalFields: { leadTpmGuestId, memberId }
            });
        }
    }

    /**
     * Set the status cache for the given guest ID.
     *
     * @param guestId identifier for the guest
     * @param statusCache JSON object containing status data
     * @param ttlMs milliseconds until expiration
     */
    public static async setByGuestId(guestId: string, statusCache: GuestEnrollmentStatusRedisModel, ttlMs?: number): Promise<void> {
        const operationId = "EnrollmentStatusRedisAdapter.setByGuestId";
        logger.info(`${operationId}: Entered`, { guestId, statusCache, ttlMs }, operationId);

        try {
            await this.connector.createOrUpdate(
                guestId,
                statusCache,
                RedisDataTypeEnum.JSON,
                ttlMs || true
            );

            logger.info(`${operationId}: Exited`, { guestId, statusCache, ttlMs }, operationId);
        } catch (error) {
            throw ErrorHandlingUtility.logUdxError(error, "Failed to set status cache for guest ID", operationId, {
                additionalFields: { guestId, statusCache }
            });
        }
    }

    /**
     * Delete the status cache for the given guest ID.
     *
     * @param guestId identifier for the guest
     */
    public static async deleteByGuestId(guestId: string): Promise<void> {
        const operationId = "EnrollmentStatusRedisAdapter.deleteByGuestId";
        logger.info(`${operationId}: Entered`, { guestId }, operationId);

        try {
            await this.connector.delete(guestId);
            logger.info(`${operationId}: Exited`, {}, operationId);
        } catch (error) {
            throw ErrorHandlingUtility.logUdxError(error, "Failed to delete status cache for guest ID", operationId, {
                additionalFields: { guestId }
            });
        }
    }
}
