import { AmqpConsumerMessageModel } from "@udx-node/amqp-connector";
import { AmqpConnectorMockUtility } from "@udx-node/amqp-connector/test-utilities";
import { EventEnvelopeMessageModel, EventEnvelopeWrapperMessageModel, EventingMockUtility } from "@udx-node/base-eventing";
import { MockModelParams, MockUtility } from "@udx-node/testing";
import { env } from "../../env";
import { SelfEnrollmentMessageModel } from "../../models/messages/self-enrollment.message.model";
import { mockAmqpHeadersMessageModel, MockAmqpHeadersMessageModelParams } from "./amqp-headers-message.mock";
import { mockSelfEnrollmentMessageModel, MockSelfEnrollmentMessageModelParams } from "./self-enrollment-message.mock";

export interface MockSelfEnrollmentAmqpConsumerMessageModelParams extends MockModelParams<EventEnvelopeMessageModel<SelfEnrollmentMessageModel>> {
    message?: MockSelfEnrollmentMessageModelParams;
    headers?: MockAmqpHeadersMessageModelParams;
}

export function mockSelfEnrollmentAmqpConsumerMessageModel(
    params?: MockSelfEnrollmentAmqpConsumerMessageModelParams
): AmqpConsumerMessageModel<EventEnvelopeWrapperMessageModel<SelfEnrollmentMessageModel>> {
    const mockedEventEnvelope = MockUtility.mockModel(EventEnvelopeMessageModel<SelfEnrollmentMessageModel>, params, {
        class: SelfEnrollmentMessageModel.name,
        data_domain: `${env.apiName}-${env.environment}`,
        data_source: env.apiName,
        event_type: "CREATE",
        primary_key_alias: "enrolleeGuestId"
    });

    mockedEventEnvelope.message = mockSelfEnrollmentMessageModel(params?.message);

    const mockedEventEnvelopeWrapper = EventingMockUtility.wrappedEventEnvelopeMessageModel(
        mockedEventEnvelope
    ) as unknown as EventEnvelopeWrapperMessageModel<SelfEnrollmentMessageModel>;

    return AmqpConnectorMockUtility.amqpConsumerMessageModel<EventEnvelopeWrapperMessageModel<SelfEnrollmentMessageModel>>({
        value: mockedEventEnvelopeWrapper,
        headers: mockAmqpHeadersMessageModel(params?.headers) as Record<string, string>
    });
}
