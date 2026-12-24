import { BiometricsIdentityProviderTypeEnum } from "@udx-node/ms-biometrics-connector";
import { FieldsMockUtility, MockListParamsType, MockModelParams, MockUtility } from "@udx-node/testing";
import { Chance } from "chance";
import { CreateBiometricProfileServiceModel } from "../../models/adapters/services/create-biometric-profile.service.model";
import { mockTemplatesServiceModel, MockTemplatesServiceModelParams } from "./templates-service.mock";

const chance = new Chance();

export interface MockCreateBiometricProfileServiceModelParams extends MockModelParams<CreateBiometricProfileServiceModel> {
    templates?: MockListParamsType<MockTemplatesServiceModelParams>;
}

export function mockCreateBiometricProfileServiceModel(
    params?: MockCreateBiometricProfileServiceModelParams
): CreateBiometricProfileServiceModel {
    const mock = MockUtility.mockModel(CreateBiometricProfileServiceModel, params, {
        guest_id: FieldsMockUtility.guestId(),
        biometric_identity_provider_type: chance.pickone(Object.values(BiometricsIdentityProviderTypeEnum))
    });

    mock.templates = MockUtility.mockArray({
        params: params?.templates,
        mockFunction: mockTemplatesServiceModel,
        defaultCount: 1
    }, false);

    for (const template of mock.templates) {
        template.reference_id = mock.guest_id;
    }

    return mock;
}
