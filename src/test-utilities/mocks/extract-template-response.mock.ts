import { ExtractTemplateResponseModel, mockCorrelationResponseModel, MockCorrelationResponseModelParams, mockNecErrorResponseModel, MockNecErrorResponseModelParams } from "@udx-node/nec-digital-platform-connector";
import { MockListParamsType, MockModelParams, MockUtility } from "@udx-node/testing";
import Chance from "chance";

const chance = new Chance();

export interface MockExtractTemplateResponseModelParams extends MockModelParams<ExtractTemplateResponseModel> {
    CorrelationId?: MockCorrelationResponseModelParams;
    Errors?: MockListParamsType<MockNecErrorResponseModelParams>;
}

export function mockExtractTemplateResponseModel(params?: MockExtractTemplateResponseModelParams): ExtractTemplateResponseModel {
    const model = MockUtility.mockModel(ExtractTemplateResponseModel, params, {
        Template: chance.string({ length: 20 })
    });
    model.CorrelationId = mockCorrelationResponseModel(params?.CorrelationId);
    model.Errors = MockUtility.mockArray({
        params: params?.Errors,
        mockFunction: mockNecErrorResponseModel
    }, true);

    return model;
}
