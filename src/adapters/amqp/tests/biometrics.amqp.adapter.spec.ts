import { AmqpProducer } from "@udx-node/amqp-connector";
import { UdxHttpError, WebErrorHandler } from "@udx-node/base-connector";
import { ProducerSendEventingError } from "@udx-node/base-eventing";
import { StatusCodesErrorHandler, UdxHttpBusinessError } from "@udx-node/base-server";
import { ErrorHandlerPriorityEnum, ErrorHandlingUtility, UdxError } from "@udx-node/error-handling";
import { LoggerMockUtility } from "@udx-node/logger";
import { RequestContext } from "@udx-node/request-context";
import { FieldsMockUtility } from "@udx-node/testing";
import { UdxValidationError, ValidationErrorHandler } from "@udx-node/validation-decorators";
import { expect } from "chai";
import sinon, { SinonStub } from "sinon";
import { env } from "../../../env";
import { SelfEnrollmentMessageModel } from "../../../models/messages/self-enrollment.message.model";
import { ImageS3KeyUtility } from "../../../utilities/image-s3-key.utility";
import { BiometricsAmqpAdapter } from "../biometrics.amqp.adapter";

ErrorHandlingUtility.configureUtility(LoggerMockUtility.logger(), {
    [ErrorHandlerPriorityEnum.LOW]: [
        [UdxHttpBusinessError, StatusCodesErrorHandler]
    ],
    [ErrorHandlerPriorityEnum.MEDIUM]: [
        [UdxValidationError, ValidationErrorHandler],
        [UdxHttpError, WebErrorHandler]
    ]
});

const leadTpmGuestId = FieldsMockUtility.guestId();
const enrolleeGuestId = FieldsMockUtility.guestId();
const imageS3Key = ImageS3KeyUtility.deriveImageS3Key(enrolleeGuestId);

describe("[Adapter] BiometricsAmqpAdapter", function() {
    describe("[Method] connect", function() {
        let amqpConnectStub: SinonStub;

        before(function() {
            sinon.stub(RequestContext, "correlationId").value(`[Method] BiometricsAmqpAdapter.connect ${FieldsMockUtility.correlationId()}`);
            amqpConnectStub = sinon.stub(AmqpProducer.prototype, "connect");
        });

        after(function() {
            sinon.restore();
        });

        context("[Success] A connection is initiated for the producer", function() {
            let caughtErr: unknown;

            before(async function() {
                amqpConnectStub.resolves();

                try {
                    await BiometricsAmqpAdapter.connect();
                } catch (error) {
                    caughtErr = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Connects", function() {
                expect(caughtErr).to.not.exist;
            });
        });
    });

    describe("[Method] publishToExchange", function() {
        let sendEventMessageStub: SinonStub;
        let message: SelfEnrollmentMessageModel;

        before(function() {
            sinon.stub(RequestContext, "correlationId").value(`[Method] BiometricsAmqpAdapter.publishToExchange ${FieldsMockUtility.correlationId()}`);
            sendEventMessageStub = sinon.stub(AmqpProducer.prototype, "sendEventMessage");
        });

        after(function() {
            sinon.restore();
        });

        context("[Success] A message is given for the regular queue", function() {
            let caughtErr: unknown;

            before(async function() {
                message = {
                    leadTpmGuestId,
                    enrolleeGuestId,
                    imageS3Key
                };
                sendEventMessageStub.resolves();

                try {
                    await BiometricsAmqpAdapter.publishToExchange(message);
                } catch (error) {
                    caughtErr = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Publishes the message to the exchange using the regular routing key", function() {
                expect(sendEventMessageStub.args[0][0][0]).to.equal(env.amqp.biometrics.exchangeName);
                expect(sendEventMessageStub.args[0][0][1]).to.equal(env.amqp.biometrics.routingKey);
                expect(sendEventMessageStub.args[0][1][0].message).to.equal(message);
                expect(caughtErr).to.not.exist;
            });
        });

        context("[Success] A message is given for the priority queue", function() {
            let caughtErr: unknown;

            before(async function() {
                message = {
                    leadTpmGuestId,
                    enrolleeGuestId,
                    imageS3Key
                };
                sendEventMessageStub.resolves();

                try {
                    await BiometricsAmqpAdapter.publishToExchange(message, true);
                } catch (error) {
                    caughtErr = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Publishes the message to the exchange using the priority routing key", function() {
                expect(sendEventMessageStub.args[0][0][0]).to.equal(env.amqp.biometrics.exchangeName);
                expect(sendEventMessageStub.args[0][0][1]).to.equal(env.amqp.biometrics.priorityRoutingKey);
                expect(sendEventMessageStub.args[0][1][0].message).to.equal(message);
                expect(caughtErr).to.not.exist;
            });
        });

        context("[Success] The producer throws a ProducerSendEventingError", function() {
            let caughtErr: unknown;

            before(async function() {
                message = {
                    leadTpmGuestId,
                    enrolleeGuestId,
                    imageS3Key
                };
                sendEventMessageStub.rejects(new ProducerSendEventingError({ message: "Stubbed ProducerSendEventingError" }));

                try {
                    await BiometricsAmqpAdapter.publishToExchange(message);
                } catch (error) {
                    caughtErr = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Swallows the ProducerSendEventingError without re-throwing", function() {
                expect(caughtErr).to.not.exist;
            });
        });

        context("[Failure] The producer throws an error", function() {
            let caughtErr: unknown;

            before(async function() {
                message = {
                    leadTpmGuestId,
                    enrolleeGuestId,
                    imageS3Key
                };
                sendEventMessageStub.rejects();

                try {
                    await BiometricsAmqpAdapter.publishToExchange(message);
                } catch (error) {
                    caughtErr = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Re-throws the error", function() {
                expect(caughtErr).to.be.instanceOf(UdxError);
            });
        });
    });
});
