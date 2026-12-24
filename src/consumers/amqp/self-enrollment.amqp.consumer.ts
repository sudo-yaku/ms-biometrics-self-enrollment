import { AmqpConsumer, AmqpConsumerMessageModel } from "@udx-node/amqp-connector";
import {
    ConsumerContextConfig,
    EventEnvelopeMessageModel,
    EventEnvelopeWrapperMessageModel
} from "@udx-node/base-eventing";
import { ErrorHandlingOverrideEnum, ErrorHandlingUtility } from "@udx-node/error-handling";
import { BiometricsIdentityProviderTemplateStatusEnum, BiometricsTemplateTypeEnum } from "@udx-node/ms-biometrics-connector";
import { ExtractTemplateResponseModel } from "@udx-node/nec-digital-platform-connector";
import { ResortAreaUtility } from "@udx-node/resort-area-code";
import { TransformUtility } from "@udx-node/transform-decorators";
import { ImageS3Adapter } from "../../adapters/aws/image.s3.adapter";
import { BiometricsServiceAdapter } from "../../adapters/services/biometrics.service.adapter";
import { NecDigitalPlatformServiceAdapter } from "../../adapters/services/nec-digital-platform.service.adapter";
import { BiometricsSelfEnrollmentResortAreaCodeEnum } from "../../enums/biometrics-self-enrollment-resort-area-code.enum";
import { TransformGroupEnum } from "../../enums/transform-groups.enum";
import { env } from "../../env";
import { IDMSNetworkError } from "../../errors/idms-network.error";
import { TemplateExtractionFailureError } from "../../errors/template-extraction-failure.error";
import { logger } from "../../logger";
import { CreateBiometricProfileServiceModel } from "../../models/adapters/services/create-biometric-profile.service.model";
import { SelfEnrollmentMessageLogicModel } from "../../models/logic/self-enrollment-message.logic.model";
import { SelfEnrollmentMessageModel } from "../../models/messages/self-enrollment.message.model";

export class SelfEnrollmentAmqpConsumer extends AmqpConsumer<EventEnvelopeWrapperMessageModel<SelfEnrollmentMessageModel>> {
    public constructor() {
        super({
            ...env.amqp.biometrics.consumer.selfEnrollment,
            clientConfig: env.amqp.biometrics.clientConfig,
            logger,
            instanceCorrelationId: env.apiCorrelationId,
            delay: { milliseconds: env.amqp.biometrics.consumer.autoPauseDelayMs }
        });
    }

    /**
     * Consumes self-enrollment messages from RabbitMQ.
     *
     * @param context the context of the message
     * @param message the message to consume
     */
    public async worker(
        context: ConsumerContextConfig,
        message: AmqpConsumerMessageModel<EventEnvelopeWrapperMessageModel<SelfEnrollmentMessageModel>>
    ): Promise<void> {
        const operationId = "SelfEnrollmentAmqpConsumer.worker";
        const headers = message?.headers ?? {};
        const eventEnvelope = (message?.value?.["uo-event-envelope"] ?? {}) as EventEnvelopeMessageModel<SelfEnrollmentMessageModel>;

        logger.info(`${operationId}: Entered`, { context, eventEnvelope }, operationId);

        this.assertMessageValueField(message || {}, operationId);

        let logicModel = {} as SelfEnrollmentMessageLogicModel;

        try {
            const convertedResortAreaCode = ResortAreaUtility.convert(
                BiometricsSelfEnrollmentResortAreaCodeEnum,
                context.resort_area_code
            );

            logicModel = TransformUtility.createModel(SelfEnrollmentMessageLogicModel, {
                convertedResortAreaCode,
                eventEnvelope,
                headers
            }, { groups: [TransformGroupEnum.FROM_MESSAGE] });
        } catch (error) {
            throw ErrorHandlingUtility.logUdxError(
                error,
                "Failed to process self-enrollment message due to invalid data",
                operationId,
                { additionalFields: { context, eventEnvelope } }
            );
        }

        const metadata = logicModel.metadata;
        const { resortAreaCode, producerCorrelationId } = metadata;
        const {
            leadTpmGuestId,
            enrolleeGuestId,
            imageS3Key
        } = logicModel.selfEnrollmentMessage;
        const isLeadTpm = leadTpmGuestId === enrolleeGuestId;
        const commonLogFields = { leadTpmGuestId, enrolleeGuestId, isLeadTpm, metadata };
        const base64HighResPhoto = await ImageS3Adapter.retrieveFileAsBase64String(env.awsS3.bucketName.profileHighRes, imageS3Key);
        let extractedTemplate: ExtractTemplateResponseModel;

        try {
            extractedTemplate = await NecDigitalPlatformServiceAdapter.extractTemplate(base64HighResPhoto, resortAreaCode);
        } catch (error) {
            const templateExtractionFailureError = new TemplateExtractionFailureError(enrolleeGuestId, error);

            // If the error is a networking error, then we want to throw an error that will cause the processor to retry
            if (ErrorHandlingUtility.isUdxError(error) && error.errorHandlingOverride === ErrorHandlingOverrideEnum.UNAVAILABLE) {
                throw ErrorHandlingUtility.logUdxError(
                    new IDMSNetworkError(
                        { message: error.message },
                        templateExtractionFailureError
                    ),
                    "Network error with IDMS",
                    operationId,
                    { additionalFields: { ...commonLogFields } }
                );

            // Otherwise, throw an error that describes the situation
            } else {
                throw ErrorHandlingUtility.logUdxError(
                    templateExtractionFailureError,
                    "Failed to extract template from photo",
                    operationId,
                    { additionalFields: { ...commonLogFields } }
                );
            }
        }

        logger.info("Parsed self-enrollment message", commonLogFields, operationId);

        // 1. This template is expected by ms-biometrics, otherwise it will
        //    extract the same template when creating the biometric profile
        // 2. It is then used by proc-biometrics-enrollment to register the
        //    biometric profile in IDMS (NEC Identification Management System)
        const necFullColorTemplate = {
            type: BiometricsTemplateTypeEnum.NECFRFC,
            uri: extractedTemplate.Template,
            status: BiometricsIdentityProviderTemplateStatusEnum.ACTIVE,
            leadTpmGuestId,
            correlationId: extractedTemplate.CorrelationId.value
        };

        // This template is used by ms-biometrics to upload the high quality
        // and (generated) low quality images when the biometric profile is
        // being created
        const imageUploadTemplate = {
            type: BiometricsTemplateTypeEnum.IMAGEHQFC,
            uri: base64HighResPhoto,
            status: BiometricsIdentityProviderTemplateStatusEnum.PENDING,
            leadTpmGuestId,
            correlationId: producerCorrelationId
        };

        // This template is used by proc-biometrics-enrollment solely to set
        // the biometric profile identity_provider.status to ENROLLED_MOBILE
        const identityProviderStatusEnrolledMobileTemplate = {
            type: BiometricsTemplateTypeEnum.IMAGEFCMB,
            leadTpmGuestId,
            correlationId: producerCorrelationId
        };

        const biometricProfileRequestModel = TransformUtility.createModel(CreateBiometricProfileServiceModel, {
            enrolleeGuestId,
            templates: [
                necFullColorTemplate,
                imageUploadTemplate,
                identityProviderStatusEnrolledMobileTemplate
            ]
        }, { groups: [TransformGroupEnum.FROM_MESSAGE] });

        try {
            await BiometricsServiceAdapter.createBiometricProfile(biometricProfileRequestModel, resortAreaCode);
        } catch (error) {
            throw ErrorHandlingUtility.logUdxError(
                error,
                "Failed to create biometric profile",
                operationId,
                { additionalFields: commonLogFields }
            );
        }

        logger.info("Successfully processed self-enrollment message", commonLogFields, operationId);
    }
}
