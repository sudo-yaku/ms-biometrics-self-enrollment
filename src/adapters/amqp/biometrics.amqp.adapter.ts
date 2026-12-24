import { AmqpProducer } from "@udx-node/amqp-connector";
import { EventEnvelopeMessageModel, ProducerSendEventingError } from "@udx-node/base-eventing";
import { ErrorHandlingUtility } from "@udx-node/error-handling";
import { env } from "../../env";
import { logger } from "../../logger";
import { SelfEnrollmentMessageModel } from "../../models/messages/self-enrollment.message.model";

export class BiometricsAmqpAdapter {
    private static producer = new AmqpProducer<any>({
        clientConfig: env.amqp.biometrics.clientConfig,
        persistent: false,
        timeoutLength: env.amqp.biometrics.timeoutLengthMs,
        logger,
        instanceCorrelationId: env.apiCorrelationId
    });

    private static EXCHANGE_NAME = env.amqp.biometrics.exchangeName;
    private static ROUTING_KEY = env.amqp.biometrics.routingKey;
    private static PRIORITY_ROUTING_KEY = env.amqp.biometrics.priorityRoutingKey;

    /**
     * Connect AMQP/RabbitMQ producer
     */
    public static async connect(): Promise<void> {
        await this.producer.connect();
    }

    /**
     * Publishes a message to the exchange
     *
     * @param message self-enrollment details
     * @param mustUsePriorityQueue whether or not to use the priority queue
     */
    public static async publishToExchange(
        message: SelfEnrollmentMessageModel,
        mustUsePriorityQueue = false
    ): Promise<void> {
        const operationId = "BiometricsAmqpAdapter.publishToExchange";
        const { leadTpmGuestId, enrolleeGuestId, imageS3Key } = message;
        const routingKey = mustUsePriorityQueue ? BiometricsAmqpAdapter.PRIORITY_ROUTING_KEY : BiometricsAmqpAdapter.ROUTING_KEY;
        const commonLogFields = {
            leadTpmGuestId,
            enrolleeGuestId,
            mustUsePriorityQueue,
            exchangeName: BiometricsAmqpAdapter.EXCHANGE_NAME,
            routingKey
        };

        logger.info(`${operationId}: Entered`, commonLogFields, operationId);

        const eventEnvelope = new EventEnvelopeMessageModel<SelfEnrollmentMessageModel>();
        eventEnvelope.class = SelfEnrollmentMessageModel.name;
        eventEnvelope.data_domain = `${env.apiName}-${env.environment}`;
        eventEnvelope.data_source = env.apiName;
        eventEnvelope.event_type = "CREATE";
        eventEnvelope.primary_key_alias = "enrolleeGuestId";

        logger.debug("Preparing to publish to exchange", {
            ...commonLogFields,
            imageS3Key,
            eventEnvelope
        }, operationId);

        eventEnvelope.message = message;

        try {
            await this.producer.sendEventMessage(
                [BiometricsAmqpAdapter.EXCHANGE_NAME, routingKey],
                [eventEnvelope]
            );
        } catch (error) {
            const udxError = ErrorHandlingUtility.logUdxError(error, "Failed to publish to biometrics exchange", operationId, {
                additionalFields: commonLogFields
            });

            // The @udx-node/amqp-connector v1.1.3 upgrade should remedy the publication timeout errors previously plaguing RabbitMQ publications.
            // Keeping this here as a stopgap. ProducerSendEventingErrors should be rare at this point.
            if (ErrorHandlingUtility.isUdxError(error, ProducerSendEventingError)) {
                logger.warn(
                    "Ignored ProducerSendEventingError that is assumed to be a false-negative result",
                    { error: udxError.getLoggerFields(true, true), ...commonLogFields },
                    operationId
                );
            } else {
                throw udxError;
            }
        }

        logger.info(`${operationId}: Exited`, commonLogFields, operationId);
    }
}
