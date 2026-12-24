import { FieldsMockUtility, MockModelParams, MockUtility } from "@udx-node/testing";
import { AmqpHeadersMessageModel } from "../../models/messages/amqp-headers.message.model";

export interface MockAmqpHeadersMessageModelParams extends MockModelParams<AmqpHeadersMessageModel> {
}

export function mockAmqpHeadersMessageModel(
    params?: MockAmqpHeadersMessageModelParams
): AmqpHeadersMessageModel {
    const mock = MockUtility.mockModel(AmqpHeadersMessageModel, params, {
        producer_correlation_id: FieldsMockUtility.correlationId()
    });

    return mock;
}
