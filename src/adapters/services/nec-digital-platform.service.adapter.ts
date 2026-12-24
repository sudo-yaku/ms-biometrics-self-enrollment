import { ErrorHandlingUtility } from "@udx-node/error-handling";
import {
    ExtractTemplateResponseModel,
    NecDigitalPlatformConnector,
    NecDigitalPlatformTokenModel
} from "@udx-node/nec-digital-platform-connector";
import { BiometricsSelfEnrollmentResortAreaCodeEnum } from "../../enums/biometrics-self-enrollment-resort-area-code.enum";
import { env } from "../../env";
import { logger } from "../../logger";
import { NecDigitalPlatformTokenRedisAdapter } from "../redis/nec-digital-platform-token.redis.adapter";

export class NecDigitalPlatformServiceAdapter {
    private static readonly connectors: { [key in BiometricsSelfEnrollmentResortAreaCodeEnum]: NecDigitalPlatformConnector } = {
        [BiometricsSelfEnrollmentResortAreaCodeEnum.UOR]: new NecDigitalPlatformConnector({
            ...env.service.necDigitalPlatform.UOR,
            logger,
            getToken: /* istanbul ignore next */
                (): Promise<NecDigitalPlatformTokenModel | null> =>
                    NecDigitalPlatformTokenRedisAdapter.getToken(BiometricsSelfEnrollmentResortAreaCodeEnum.UOR),
            saveToken: /* istanbul ignore next */
                (token: NecDigitalPlatformTokenModel): Promise<void> =>
                    NecDigitalPlatformTokenRedisAdapter.saveToken(BiometricsSelfEnrollmentResortAreaCodeEnum.UOR, token)
        })
    };

    /**
     * Extract image template from NEC API
     *
     * @param base64Image base64 image string
     * @param resortAreaCode identifier for the resort
     * @returns response data including the extracted template
     */
    public static async extractTemplate(
        base64Image: string,
        resortAreaCode: BiometricsSelfEnrollmentResortAreaCodeEnum
    ): Promise<ExtractTemplateResponseModel> {
        const operationId = "NecDigitalPlatformServiceAdapter.extractTemplate";
        logger.info(`${operationId}: Entered`, { resortAreaCode }, operationId);

        try {
            const res = await this.connectors[resortAreaCode].extractTemplate(base64Image);
            return res.data;
        } catch (error) {
            throw ErrorHandlingUtility.logUdxError(error, "NEC extract image template API failed", operationId);
        }
    }
}
