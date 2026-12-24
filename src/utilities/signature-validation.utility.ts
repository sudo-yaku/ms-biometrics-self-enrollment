import { StructureValidationHttpBusinessError } from "@udx-node/base-server";
import { ErrorHandlingUtility } from "@udx-node/error-handling";
import { DateTime } from "luxon";
import { env } from "../env";
import { InvalidSignatureError } from "../errors/invalid-signature.error";
import { SignatureExpiredError } from "../errors/signature-expired.error";
import { logger } from "../logger";
import { CryptoUtility } from "./crypto.utility";

export class SignatureValidationUtility {
    /**
     * Validates the given signature is authentic and the given timestamp is
     * within the configured age range.
     *
     * @param guestId guest ID
     * @param timestamp ISO string
     * @param signature HMAC of `guestId` concatenated with `timestamp`
     */
    public static validateAuthenticityAndAge(guestId: string, timestamp: string, signature: string): void {
        const operationId = "ValidateSignatureUtility.validateAuthenticityAndAge";
        logger.info(`${operationId}: Entered`, { guestId, timestamp }, operationId);

        if (!env.featureFlag.useSignatureValidation) {
            logger.warn("Skipping signature validation", { guestId, timestamp }, operationId);

            return;
        }

        const timestampDateTime = DateTime.fromISO(timestamp);

        if (!timestampDateTime.isValid) {
            throw ErrorHandlingUtility.logUdxError(
                new StructureValidationHttpBusinessError({
                    invalid_params: [{
                        field: "timestamp",
                        rule: "Timestamp must be a valid date-time in ISO format",
                        rule_code: ["ValidTimestamp"]
                    }]
                }),
                "Timestamp is not a valid date-time in ISO format",
                operationId,
                { additionalFields: { guestId, timestamp } }
            );
        }

        const timestampAgeInMilliseconds = Math.abs(timestampDateTime.diffNow().milliseconds);

        if (timestampAgeInMilliseconds > env.signatureValidation.maximumTimestampAgeInMilliseconds) {
            throw ErrorHandlingUtility.logUdxError(
                new SignatureExpiredError(),
                "Signature Expired",
                operationId,
                { additionalFields: { guestId, timestamp, timestampAgeInMilliseconds } }
            );
        }

        const hmac = CryptoUtility.getHmac(env.signatureValidation.hmacSecret, guestId + timestamp);

        if (hmac !== signature) {
            throw ErrorHandlingUtility.logUdxError(
                new InvalidSignatureError(),
                "Invalid signature",
                operationId,
                { additionalFields: { guestId, timestamp, signature, hmac } }
            );
        }

        logger.info(`${operationId}: Exited`, { guestId, timestamp }, operationId);
    }
}
