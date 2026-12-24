import { BiometricsIdentityProviderTemplateStatusEnum, BiometricsIdentityTemplateUriTypeEnum, BiometricsTemplateTypeEnum } from "@udx-node/ms-biometrics-connector";
import { FieldsMockUtility, MockModelParams, MockUtility } from "@udx-node/testing";
import { Chance } from "chance";
import { TemplatesServiceModel } from "../../models/adapters/services/templates.service.model";

const chance = new Chance();

export interface MockTemplatesServiceModelParams extends MockModelParams<TemplatesServiceModel> {
}

export function mockTemplatesServiceModel(
    params?: MockTemplatesServiceModelParams
): TemplatesServiceModel {
    const mock = MockUtility.mockModel(TemplatesServiceModel, params, {
        type: chance.pickone(Object.values(BiometricsTemplateTypeEnum)),
        quality_score: chance.integer({ min: 0, max: 100 }),
        uri_type: chance.pickone(Object.values(BiometricsIdentityTemplateUriTypeEnum)),
        reference_id: chance.guid(),
        correlation_id: FieldsMockUtility.correlationId(),
        status: chance.pickone(Object.values(BiometricsIdentityProviderTemplateStatusEnum)),
        uri: chance.string()
    });

    return mock;
}
