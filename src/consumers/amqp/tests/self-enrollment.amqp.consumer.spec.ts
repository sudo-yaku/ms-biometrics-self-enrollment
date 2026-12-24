import { AmqpConsumerMessageModel } from "@udx-node/amqp-connector";
import { UdxHttpError, WebErrorHandler } from "@udx-node/base-connector";
import {
    ConsumerContextConfig,
    ConsumerMockUtility,
    EventEnvelopeWrapperMessageModel,
    MalformedDataEventingError,
    DownstreamEventingError
} from "@udx-node/base-eventing";
import { UnavailableHttpBusinessError } from "@udx-node/base-server";
import { ErrorHandlerPriorityEnum, ErrorHandlingOverrideEnum, ErrorHandlingUtility, UdxNetworkError, UdxUnknownError } from "@udx-node/error-handling";
import { LoggerMockUtility } from "@udx-node/logger";
import { BiometricsIdentityProviderTemplateStatusEnum, BiometricsIdentityProviderTypeEnum, BiometricsIdentityTemplateUriTypeEnum, BiometricsTemplateTypeEnum } from "@udx-node/ms-biometrics-connector";
import { ExtractTemplateResponseModel, mockBase64String } from "@udx-node/nec-digital-platform-connector";
import { ResortAreaUtility } from "@udx-node/resort-area-code";
import { FieldsMockUtility } from "@udx-node/testing";
import { TransformUtility, UdxTransformationError } from "@udx-node/transform-decorators";
import { expect } from "chai";
import sinon, { SinonSpy, SinonStub } from "sinon";
import { ImageS3Adapter } from "../../../adapters/aws/image.s3.adapter";
import { BiometricsServiceAdapter } from "../../../adapters/services/biometrics.service.adapter";
import { NecDigitalPlatformServiceAdapter } from "../../../adapters/services/nec-digital-platform.service.adapter";
import { SelfEnrollmentAmqpConsumer } from "../../../consumers/amqp/self-enrollment.amqp.consumer";
import { BiometricsSelfEnrollmentResortAreaCodeEnum } from "../../../enums/biometrics-self-enrollment-resort-area-code.enum";
import { TransformGroupEnum } from "../../../enums/transform-groups.enum";
import { env } from "../../../env";
import { TemplateExtractionFailureError } from "../../../errors/template-extraction-failure.error";
import { CreateBiometricProfileServiceModel } from "../../../models/adapters/services/create-biometric-profile.service.model";
import { SelfEnrollmentMessageModel } from "../../../models/messages/self-enrollment.message.model";
import { mockExtractTemplateResponseModel } from "../../../test-utilities/mocks/extract-template-response.mock";
import { mockSelfEnrollmentAmqpConsumerMessageModel } from "../../../test-utilities/mocks/self-enrollment-amqp-consumer-message.mock";

ErrorHandlingUtility.configureUtility(LoggerMockUtility.logger(), {
    [ErrorHandlerPriorityEnum.LOW]: [
        [UdxHttpError, WebErrorHandler]
    ]
});

describe("[Adapter] SelfEnrollmentAmqpConsumer", function() {
    describe("[Method] worker", function() {
        let consumer: SelfEnrollmentAmqpConsumer;
        let createBiometricProfileStub: SinonStub;
        let messageContext: ConsumerContextConfig;
        let resortAreaCode: BiometricsSelfEnrollmentResortAreaCodeEnum;
        let base64HighResPhoto: string;
        let retrieveFileAsBase64StringStub: SinonStub;
        let extractTemplateStub: SinonStub;

        before(function() {
            consumer = new SelfEnrollmentAmqpConsumer();
            resortAreaCode = BiometricsSelfEnrollmentResortAreaCodeEnum.UOR;
            messageContext = ConsumerMockUtility.consumerContextConfig({ resort_area_code: resortAreaCode });
            base64HighResPhoto = mockBase64String();
            retrieveFileAsBase64StringStub = sinon.stub(ImageS3Adapter, "retrieveFileAsBase64String");
            extractTemplateStub = sinon.stub(NecDigitalPlatformServiceAdapter, "extractTemplate");
            createBiometricProfileStub = sinon.stub(BiometricsServiceAdapter, "createBiometricProfile");
        });

        after(function() {
            sinon.restore();
        });

        context("[Success] A valid message is consumed", function() {
            const leadTpmGuestId = "lead TPM";
            let enrolleeGuestId: string;
            let referenceId: string;
            let message: AmqpConsumerMessageModel<EventEnvelopeWrapperMessageModel<SelfEnrollmentMessageModel>>;
            let extractedTemplate: ExtractTemplateResponseModel;
            let caughtError: any;

            before(async function() {
                enrolleeGuestId = FieldsMockUtility.guestId();
                referenceId = `${env.apiName}:${env.environment}:${leadTpmGuestId}`;
                message = mockSelfEnrollmentAmqpConsumerMessageModel({
                    headers: {
                        producer_correlation_id: FieldsMockUtility.correlationId()
                    },
                    message: {
                        leadTpmGuestId,
                        enrolleeGuestId
                    }
                });
                retrieveFileAsBase64StringStub.resolves(base64HighResPhoto);
                extractedTemplate = mockExtractTemplateResponseModel({ Template: base64HighResPhoto });
                extractTemplateStub.resolves(extractedTemplate);

                try {
                    await consumer.worker(messageContext, message);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Creates the biometric profile", function() {
                expect(createBiometricProfileStub.called).to.be.true;
                expect(caughtError).to.not.exist;

                const requestMock = createBiometricProfileStub.args[0][0] as CreateBiometricProfileServiceModel;
                const messagePayloadMock = message.value?.["uo-event-envelope"].message as SelfEnrollmentMessageModel;
                const messageHeadersMock = message.headers as { producer_correlation_id?: string };

                expect(requestMock.guest_id).to.equal(messagePayloadMock.enrolleeGuestId);
                expect(requestMock.biometric_identity_provider_type).to.equal(BiometricsIdentityProviderTypeEnum.NECIDMS);

                const necFullColorTemplateMock = requestMock.templates[0];

                expect(necFullColorTemplateMock.type).to.equal(BiometricsTemplateTypeEnum.NECFRFC);
                expect(necFullColorTemplateMock.uri_type).to.equal(BiometricsIdentityTemplateUriTypeEnum.DATA);
                expect(necFullColorTemplateMock.reference_id).to.equal(referenceId);
                expect(necFullColorTemplateMock.correlation_id).to.be.a("string").that.equals(requestMock.templates[0].correlation_id);
                expect(necFullColorTemplateMock.status).to.equal(BiometricsIdentityProviderTemplateStatusEnum.ACTIVE);
                expect(necFullColorTemplateMock.uri).to.equal(base64HighResPhoto);

                const imageUploadTemplateMock = requestMock.templates[1];

                expect(imageUploadTemplateMock.type).to.equal(BiometricsTemplateTypeEnum.IMAGEHQFC);
                expect(imageUploadTemplateMock.uri_type).to.equal(BiometricsIdentityTemplateUriTypeEnum.DATA);
                expect(imageUploadTemplateMock.reference_id).to.equal(referenceId);
                expect(imageUploadTemplateMock.correlation_id).to.be.a("string").that.equals(messageHeadersMock.producer_correlation_id);
                expect(imageUploadTemplateMock.status).to.equal(BiometricsIdentityProviderTemplateStatusEnum.PENDING);
                expect(imageUploadTemplateMock.uri).to.equal(base64HighResPhoto);

                const identityProviderStatusTemplateMock = requestMock.templates[2];

                expect(identityProviderStatusTemplateMock.type).to.equal(BiometricsTemplateTypeEnum.IMAGEFCMB);
                expect(identityProviderStatusTemplateMock.uri_type).to.equal(BiometricsIdentityTemplateUriTypeEnum.DATA);
                expect(identityProviderStatusTemplateMock.reference_id).to.equal(referenceId);
                expect(identityProviderStatusTemplateMock.correlation_id).to.be.a("string").that.equals(messageHeadersMock.producer_correlation_id);
                expect(identityProviderStatusTemplateMock.status).to.be.undefined;
                expect(identityProviderStatusTemplateMock.uri).to.be.undefined;
            });
        });

        context("[Failure] The value field was not successfully parsed from the message", function() {
            let message: AmqpConsumerMessageModel<EventEnvelopeWrapperMessageModel<SelfEnrollmentMessageModel>>;
            let caughtError: any;

            before(async function() {
                message = null as unknown as AmqpConsumerMessageModel<EventEnvelopeWrapperMessageModel<SelfEnrollmentMessageModel>>;

                try {
                    await consumer.worker(messageContext, message);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws MalformedDataEventingError", function() {
                expect(caughtError).to.be.an.instanceOf(MalformedDataEventingError);
                expect(createBiometricProfileStub.called).to.be.false;
            });
        });

        context("[Failure] The resort area code is invalid", function() {
            let message: AmqpConsumerMessageModel<EventEnvelopeWrapperMessageModel<SelfEnrollmentMessageModel>>;
            let convertSpy: SinonSpy;
            let caughtError: any;

            before(async function() {
                const contextMock = ConsumerMockUtility.consumerContextConfig();
                convertSpy = sinon.spy(ResortAreaUtility, "convert");

                message = mockSelfEnrollmentAmqpConsumerMessageModel();

                try {
                    await consumer.worker(contextMock, message);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Detects the invalid resort area code", function() {
                expect(convertSpy.exceptions[0]).to.exist;
            });

            it("Re-throws the InvalidResortAreaCode error as a UdxUnknownError", function() {
                expect(caughtError).to.be.an.instanceOf(UdxUnknownError);
                expect(caughtError.message).to.equal("'undefined' is not a valid ResortAreaCode");
                expect(createBiometricProfileStub.called).to.be.false;
            });
        });

        context("[Failure] The lead TPM's guest ID is missing", function() {
            let message: AmqpConsumerMessageModel<EventEnvelopeWrapperMessageModel<SelfEnrollmentMessageModel>>;
            let caughtError: any;

            before(async function() {
                message = mockSelfEnrollmentAmqpConsumerMessageModel();
                delete (message.value?.["uo-event-envelope"].message as any).leadTpmGuestId;

                try {
                    await consumer.worker(messageContext, message);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws UdxTransformationError", function() {
                expect(caughtError).to.be.an.instanceOf(UdxTransformationError);
                expect(caughtError.message).to.equal("An error occurred while transforming the model.");
                expect(createBiometricProfileStub.called).to.be.false;
            });
        });

        context("[Failure] The enrollee's guest ID is missing", function() {
            let message: AmqpConsumerMessageModel<EventEnvelopeWrapperMessageModel<SelfEnrollmentMessageModel>>;
            let caughtError: any;

            before(async function() {
                message = mockSelfEnrollmentAmqpConsumerMessageModel();
                delete (message.value?.["uo-event-envelope"].message as any).enrolleeGuestId;

                try {
                    await consumer.worker(messageContext, message);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws UdxTransformationError", function() {
                expect(caughtError).to.be.an.instanceOf(UdxTransformationError);
                expect(caughtError.message).to.equal("An error occurred while transforming the model.");
                expect(createBiometricProfileStub.called).to.be.false;
            });
        });

        context("[Failure] The AWS S3 image key of the enrollee's photo is missing", function() {
            let message: AmqpConsumerMessageModel<EventEnvelopeWrapperMessageModel<SelfEnrollmentMessageModel>>;
            let caughtError: any;

            before(async function() {
                message = mockSelfEnrollmentAmqpConsumerMessageModel();
                delete (message.value?.["uo-event-envelope"].message as any).imageS3Key;

                try {
                    await consumer.worker(messageContext, message);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws UdxTransformationError", function() {
                expect(caughtError).to.be.an.instanceOf(UdxTransformationError);
                expect(caughtError.message).to.equal("An error occurred while transforming the model.");
                expect(caughtError.nestedError.selector).to.equal("imageS3Key");
                expect(caughtError.nestedError.key).to.equal("imageS3Key");
                expect(createBiometricProfileStub.called).to.be.false;
            });
        });

        context("[Failure] The class field of the event envelope is missing", function() {
            let message: AmqpConsumerMessageModel<EventEnvelopeWrapperMessageModel<SelfEnrollmentMessageModel>>;
            let caughtError: any;

            before(async function() {
                message = mockSelfEnrollmentAmqpConsumerMessageModel();
                delete (message.value?.["uo-event-envelope"] as any).class;

                try {
                    await consumer.worker(messageContext, message);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws UdxTransformationError", function() {
                expect(caughtError).to.be.an.instanceOf(UdxTransformationError);
                expect(caughtError.message).to.equal("An error occurred while transforming the model.");
                expect(caughtError.nestedError.selector).to.equal("eventEnvelope.class");
                expect(caughtError.nestedError.key).to.equal("class");
                expect(createBiometricProfileStub.called).to.be.false;
            });
        });

        context("[Failure] The data_domain field of the event envelope is missing", function() {
            let message: AmqpConsumerMessageModel<EventEnvelopeWrapperMessageModel<SelfEnrollmentMessageModel>>;
            let caughtError: any;

            before(async function() {
                message = mockSelfEnrollmentAmqpConsumerMessageModel();
                delete (message.value?.["uo-event-envelope"] as any).data_domain;

                try {
                    await consumer.worker(messageContext, message);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws UdxTransformationError", function() {
                expect(caughtError).to.be.an.instanceOf(UdxTransformationError);
                expect(caughtError.message).to.equal("An error occurred while transforming the model.");
                expect(caughtError.nestedError.selector).to.equal("eventEnvelope.data_domain");
                expect(caughtError.nestedError.key).to.equal("dataDomain");
                expect(createBiometricProfileStub.called).to.be.false;
            });
        });

        context("[Failure] The data_source field of the event envelope is missing", function() {
            let message: AmqpConsumerMessageModel<EventEnvelopeWrapperMessageModel<SelfEnrollmentMessageModel>>;
            let caughtError: any;

            before(async function() {
                message = mockSelfEnrollmentAmqpConsumerMessageModel();
                delete (message.value?.["uo-event-envelope"] as any).data_source;

                try {
                    await consumer.worker(messageContext, message);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws UdxTransformationError", function() {
                expect(caughtError).to.be.an.instanceOf(UdxTransformationError);
                expect(caughtError.message).to.equal("An error occurred while transforming the model.");
                expect(caughtError.nestedError.selector).to.equal("eventEnvelope.data_source");
                expect(caughtError.nestedError.key).to.equal("dataSource");
                expect(createBiometricProfileStub.called).to.be.false;
            });
        });

        context("[Failure] The event_type field of the event envelope is missing", function() {
            let message: AmqpConsumerMessageModel<EventEnvelopeWrapperMessageModel<SelfEnrollmentMessageModel>>;
            let caughtError: any;

            before(async function() {
                message = mockSelfEnrollmentAmqpConsumerMessageModel();
                delete (message.value?.["uo-event-envelope"] as any).event_type;

                try {
                    await consumer.worker(messageContext, message);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws UdxTransformationError", function() {
                expect(caughtError).to.be.an.instanceOf(UdxTransformationError);
                expect(caughtError.message).to.equal("An error occurred while transforming the model.");
                expect(caughtError.nestedError.selector).to.equal("eventEnvelope.event_type");
                expect(caughtError.nestedError.key).to.equal("eventType");
                expect(createBiometricProfileStub.called).to.be.false;
            });
        });

        context("[Failure] The primary_key_alias field of the event envelope is missing", function() {
            let message: AmqpConsumerMessageModel<EventEnvelopeWrapperMessageModel<SelfEnrollmentMessageModel>>;
            let caughtError: any;

            before(async function() {
                message = mockSelfEnrollmentAmqpConsumerMessageModel();
                delete (message.value?.["uo-event-envelope"] as any).primary_key_alias;

                try {
                    await consumer.worker(messageContext, message);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws UdxTransformationError", function() {
                expect(caughtError).to.be.an.instanceOf(UdxTransformationError);
                expect(caughtError.message).to.equal("An error occurred while transforming the model.");
                expect(caughtError.nestedError.selector).to.equal("eventEnvelope.primary_key_alias");
                expect(caughtError.nestedError.key).to.equal("primaryKeyAlias");
                expect(createBiometricProfileStub.called).to.be.false;
            });
        });

        context("[Failure] There is a network error extracting the template from the photo", function() {
            const leadTpmGuestId = "lead TPM";
            let enrolleeGuestId: string;
            let message: AmqpConsumerMessageModel<EventEnvelopeWrapperMessageModel<SelfEnrollmentMessageModel>>;
            let caughtError: any;

            before(async function() {
                enrolleeGuestId = FieldsMockUtility.guestId();
                message = mockSelfEnrollmentAmqpConsumerMessageModel({
                    message: {
                        leadTpmGuestId,
                        enrolleeGuestId
                    }
                });
                retrieveFileAsBase64StringStub.resolves(base64HighResPhoto);
                extractTemplateStub.rejects(new UdxNetworkError("timeout of 5000ms exceeded"));

                try {
                    await consumer.worker(messageContext, message);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws DownstreamEventingError", function() {
                expect(caughtError).to.be.an.instanceOf(DownstreamEventingError);
                expect(caughtError.message).to.equal("timeout of 5000ms exceeded");
                expect(createBiometricProfileStub.called).to.be.false;
            });

            it("Exposes a nested 422 TemplateExtractionFailureError", function() {
                expect(caughtError.nestedError).to.be.an.instanceOf(TemplateExtractionFailureError);
                expect(caughtError.nestedError.message).to.equal(`Failed to extract template from photo of guest: ${enrolleeGuestId}`);
                expect(caughtError.nestedError.serviceErrorCode).to.equal(422);
            });
        });

        context("[Failure] There is a non-network error extracting the template from the photo", function() {
            const leadTpmGuestId = "lead TPM";
            let enrolleeGuestId: string;
            let message: AmqpConsumerMessageModel<EventEnvelopeWrapperMessageModel<SelfEnrollmentMessageModel>>;
            let caughtError: any;

            before(async function() {
                enrolleeGuestId = FieldsMockUtility.guestId();
                message = mockSelfEnrollmentAmqpConsumerMessageModel({
                    message: {
                        leadTpmGuestId,
                        enrolleeGuestId
                    }
                });
                retrieveFileAsBase64StringStub.resolves(base64HighResPhoto);
                extractTemplateStub.rejects();

                try {
                    await consumer.worker(messageContext, message);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws a 422 TemplateExtractionFailureError", function() {
                expect(caughtError).to.be.an.instanceOf(TemplateExtractionFailureError);
                expect(caughtError.message).to.equal(`Failed to extract template from photo of guest: ${enrolleeGuestId}`);
                expect(caughtError.serviceErrorCode).to.equal(422);
                expect(createBiometricProfileStub.called).to.be.false;
            });
        });

        context("[Failure] The template type requires the uri field to be present but it is missing", function() {
            const leadTpmGuestId = "lead TPM";
            let enrolleeGuestId: string;
            let message: AmqpConsumerMessageModel<EventEnvelopeWrapperMessageModel<SelfEnrollmentMessageModel>>;
            let extractedTemplate: ExtractTemplateResponseModel;
            let caughtError: any;
            let createModelStub: SinonStub;
            let templateType: BiometricsTemplateTypeEnum;

            before(async function() {
                enrolleeGuestId = FieldsMockUtility.guestId();
                message = mockSelfEnrollmentAmqpConsumerMessageModel();
                retrieveFileAsBase64StringStub.resolves(base64HighResPhoto);
                extractedTemplate = mockExtractTemplateResponseModel({ Template: base64HighResPhoto });
                extractTemplateStub.resolves(extractedTemplate);
                templateType = BiometricsTemplateTypeEnum.IMAGEHQFC;
                createModelStub = sinon.stub(TransformUtility, "createModel");
                createModelStub.withArgs(
                    CreateBiometricProfileServiceModel,
                    sinon.match.any,
                    { groups: [TransformGroupEnum.FROM_MESSAGE] }
                ).callsFake(() => {
                    TransformUtility.createModel(CreateBiometricProfileServiceModel, {
                        enrolleeGuestId,
                        templates: [{
                            type: templateType,
                            leadTpmGuestId,
                            correlationId: FieldsMockUtility.correlationId()
                        }]
                    }, { groups: [TransformGroupEnum.FROM_MESSAGE, "test"] });
                });
                createModelStub.callThrough();

                try {
                    await consumer.worker(messageContext, message);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
                createModelStub.restore();
            });

            it("Throws UdxTransformationError", function() {
                expect(caughtError).to.be.an.instanceOf(UdxTransformationError);
                expect(caughtError.message).to.equal("An error occurred while transforming the model.");
                expect(caughtError.selector).to.equal("FUNCTION");
                expect(caughtError.key).to.equal("type");
                expect(caughtError.transformObject.type).to.equal(templateType);
                expect(createBiometricProfileStub.called).to.be.false;
            });
        });

        context("[Failure] There is an error creating the biometric profile", function() {
            const leadTpmGuestId = "lead TPM";
            let enrolleeGuestId: string;
            let referenceId: string;
            let message: AmqpConsumerMessageModel<EventEnvelopeWrapperMessageModel<SelfEnrollmentMessageModel>>;
            let extractedTemplate: ExtractTemplateResponseModel;
            let caughtError: any;

            before(async function() {
                enrolleeGuestId = FieldsMockUtility.guestId();
                referenceId = `${env.apiName}:${env.environment}:${leadTpmGuestId}`;
                message = mockSelfEnrollmentAmqpConsumerMessageModel();
                retrieveFileAsBase64StringStub.resolves(base64HighResPhoto);
                extractedTemplate = mockExtractTemplateResponseModel({ Template: base64HighResPhoto });
                extractTemplateStub.resolves(extractedTemplate);
                createBiometricProfileStub.rejects(new UnavailableHttpBusinessError({}));

                try {
                    await consumer.worker(messageContext, message);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Re-throws the error to trigger a retry if configured to do so", function() {
                expect(createBiometricProfileStub.called).to.be.true;
                expect(caughtError).to.be.an.instanceOf(UnavailableHttpBusinessError);
                expect(caughtError.errorHandlingOverride).to.equal(ErrorHandlingOverrideEnum.UNAVAILABLE);
            });
        });
    });
});
