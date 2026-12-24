import { MockModelParams, MockUtility } from "@udx-node/testing";
import { Chance } from "chance";
import {
    GuestBiometricEnrollmentRequestModel
} from "../../models/api/biometric-self-enrollment-profile-operations/guest-biometric-enrollment.request.model";

const chance = new Chance();

export interface MockGuestBiometricEnrollmentRequestModelParams extends MockModelParams<GuestBiometricEnrollmentRequestModel> {
}

export function mockGuestBiometricEnrollmentRequestModel(params?: MockGuestBiometricEnrollmentRequestModelParams): GuestBiometricEnrollmentRequestModel {
    const model = MockUtility.mockModel(GuestBiometricEnrollmentRequestModel, params, {
        photo: chance.guid()
    });

    return model;
}
