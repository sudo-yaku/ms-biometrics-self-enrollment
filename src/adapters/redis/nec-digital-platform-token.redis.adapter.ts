import { ErrorHandlingUtility } from "@udx-node/error-handling";
import { NecDigitalPlatformTokenModel } from "@udx-node/nec-digital-platform-connector";
import { RedisConnector, RedisConnectorConfig, RedisDataTypeEnum } from "@udx-node/redis-connector";
import { BiometricsSelfEnrollmentResortAreaCodeEnum } from "../../enums/biometrics-self-enrollment-resort-area-code.enum";
import { env } from "../../env";
import { logger } from "../../logger";

const commonRedisKeyPrefix = `${env.apiName}:${env.environment}`;
const commonRedisConnectorConfig: RedisConnectorConfig<NecDigitalPlatformTokenModel> = {
    ...env.redis.biometricsSelfEnrollment,
    ...env.redis.necDigitalPlatformToken,
    classType: NecDigitalPlatformTokenModel,
    instanceCorrelationId: env.apiCorrelationId,
    logger,
    prefix: commonRedisKeyPrefix
};

export class NecDigitalPlatformTokenRedisAdapter {
    public static readonly CACHE_KEY = "necDigitalPlatformToken";

    private static readonly connectors: { [key in BiometricsSelfEnrollmentResortAreaCodeEnum]: RedisConnector<NecDigitalPlatformTokenModel> } = {
        [BiometricsSelfEnrollmentResortAreaCodeEnum.UOR]: new RedisConnector<NecDigitalPlatformTokenModel>({
            ...commonRedisConnectorConfig,
            prefix: `${commonRedisKeyPrefix}:UOR`
        })
    };

    /**
     * Get token from cache, or null if not cached.
     *
     * @param resortAreaCode identifier for the resort
     * @returns the cached token, or null if none exist
     */
    public static async getToken(
        resortAreaCode: BiometricsSelfEnrollmentResortAreaCodeEnum
    ): Promise<NecDigitalPlatformTokenModel | null> {
        const operationId = "NecDigitalPlatformTokenRedisAdapter.getToken";

        logger.info(`${operationId}: Entered`, { resortAreaCode }, operationId);

        try {
            const cachedToken = await this.connectors[resortAreaCode].get(
                NecDigitalPlatformTokenRedisAdapter.CACHE_KEY,
                RedisDataTypeEnum.JSON
            );

            logger.info(`${operationId}: Exited`, {}, operationId);

            return cachedToken;
        } catch (error) {
            ErrorHandlingUtility.logUdxError(error, "Failed to get token from cache", operationId);

            return null;
        }
    }

    /**
     * Save token to cache.
     *
     * @param resortAreaCode identifier for the resort
     * @param token the token to cache
     */
    public static async saveToken(
        resortAreaCode: BiometricsSelfEnrollmentResortAreaCodeEnum,
        token: NecDigitalPlatformTokenModel
    ): Promise<void> {
        const operationId = "NecDigitalPlatformTokenRedisAdapter.saveToken";

        logger.info(`${operationId}: Entered`, { resortAreaCode }, operationId);

        try {
            await this.connectors[resortAreaCode].createOrUpdate(
                NecDigitalPlatformTokenRedisAdapter.CACHE_KEY,
                token,
                RedisDataTypeEnum.JSON,
                true
            );
        } catch (error) {
            ErrorHandlingUtility.logUdxError(error, "Failed to save token to cache", operationId);
        }
    }
}
