import { ErrorHandlingUtility } from "@udx-node/error-handling";
import { RedisConnector, RedisDataTypeEnum, NUMBER_TYPE } from "@udx-node/redis-connector";
import { env } from "../../env";
import { logger } from "../../logger";

export class LastRequestTimestampRedisAdapter {
    private static connector = new RedisConnector<number>({
        logger,
        instanceCorrelationId: env.apiCorrelationId,
        ...env.redis.biometricsSelfEnrollment,
        classType: NUMBER_TYPE
    });

    /**
     * Gets the last request timestamp for the given guest ID or null if not cached.
     *
     * @param guestId identifier for the guest
     * @returns if cached, last request timestamp as number of milliseconds elapsed since the epoch; otherwise, null
     */
    public static async getByGuestId(guestId: string): Promise<number | null> {
        const operationId = "LastRequestTimestampRedisAdapter.getByGuestId";
        const cacheKey = `LLT_${guestId}`;
        logger.info(`${operationId}: Entered`, { guestId, cacheKey }, operationId);

        try {
            const value = await this.connector.get(cacheKey);
            if (!value) {
                return null;
            }
            return value;
        } catch (error) {
            ErrorHandlingUtility.logUdxError(error, "Failed to get last request time for guest ID from the cache", operationId, {
                additionalFields: { guestId, cacheKey }
            });

            return null;
        }
    }

    /**
     * Caches the last request timestamp for the given guest ID.
     *
     * @param guestId identifier for the guest
     * @param timestamp the number of milliseconds elapsed since the epoch until the last request
     */
    public static async setByGuestId(guestId: string, timestamp: number): Promise<void> {
        const operationId = "LastRequestTimestampRedisAdapter.setByGuestId";
        const cacheKey = `LLT_${guestId}`;
        logger.info(`${operationId}: Entered`, { guestId, timestamp, cacheKey }, operationId);

        try {
            await this.connector.createOrUpdate(cacheKey, timestamp, RedisDataTypeEnum.NUMBER, true);
        } catch (error) {
            ErrorHandlingUtility.logUdxError(error, "Failed to cache last request timestamp for guest ID", operationId, {
                additionalFields: { guestId, timestamp, cacheKey }
            });
        }
    }
}
