import { TooManyRequestsHttpBusinessError } from "@udx-node/base-server";
import { LastRequestTimestampRedisAdapter } from "../adapters/redis/last-request-timestamp.redis.adapter";
import { UdxErrorProblemEnum } from "../enums/udx-error-problem.enum";
import { env } from "../env";
import { logger } from "../logger";

export class RateLimitingUtility {
    /**
     * Utility to block attempts to overwhelm the service with requests.
     *
     * @param guestId guest id
     */
    public static async rateLimitLastRequest(guestId: string): Promise<void> {
        const operationId = "RateLimitingUtility.rateLimitLastRequest";
        logger.info(`${operationId}: Entered`, { guestId }, operationId);

        const lastTimestamp = await LastRequestTimestampRedisAdapter.getByGuestId(guestId);
        const nowTimestamp = Date.now();

        if (typeof lastTimestamp === "number") {
            const timeDiff = nowTimestamp - lastTimestamp;

            if (timeDiff < env.rateLimit.lastRequestThresholdMs) {
                logger.warn("Rate limited because not enough time has passed since last request",
                    { guestId, nowTimestamp, lastTimestamp, timeDiff, lastRequestThresholdMs: env.rateLimit.lastRequestThresholdMs },
                    operationId);

                throw new TooManyRequestsHttpBusinessError({ problem: UdxErrorProblemEnum.TOO_MANY_REQUESTS });
            }
        }

        await LastRequestTimestampRedisAdapter.setByGuestId(guestId, nowTimestamp);

        logger.info(`${operationId}: Exited`, { guestId }, operationId);
    }
}
