import { FieldsMockUtility, MockListParamsType, MockModelParams, MockUtility } from "@udx-node/testing";
import { GuestEnrollmentStatusEnum } from "../../enums/guest-enrollment-status.enum";
import { EnrollmentStatusAndEligibilityLogicModel } from "../../models/logic/enrollment-status-and-eligibility.logic.model";
import { GuestEnrollmentStatusAndEligibilityLogicModel } from "../../models/logic/guest-enrollment-status-and-eligibility.logic.model";

export interface MockEnrollmentStatusAndEligibilityLogicModelParams extends MockModelParams<EnrollmentStatusAndEligibilityLogicModel> {}

export function mockEnrollmentStatusAndEligibilityLogicModel(params?: MockEnrollmentStatusAndEligibilityLogicModelParams): EnrollmentStatusAndEligibilityLogicModel {
    const model = MockUtility.mockModel(EnrollmentStatusAndEligibilityLogicModel, params, {
        guestId: FieldsMockUtility.guestId(),
        status: GuestEnrollmentStatusEnum.UNENROLLED,
        inEnrollmentWindow: true
    });

    return model;
}

export interface MockGuestEnrollmentStatusAndEligibilityLogicModelParams extends MockEnrollmentStatusAndEligibilityLogicModelParams {
    travelParty?: MockListParamsType<MockEnrollmentStatusAndEligibilityLogicModelParams>;
}

export function mockGuestEnrollmentStatusAndEligibilityLogicModel(params?: MockGuestEnrollmentStatusAndEligibilityLogicModelParams): GuestEnrollmentStatusAndEligibilityLogicModel {
    const model = MockUtility.mockModel(GuestEnrollmentStatusAndEligibilityLogicModel, params, {
        guestId: FieldsMockUtility.guestId(),
        status: GuestEnrollmentStatusEnum.UNENROLLED,
        inEnrollmentWindow: false
    });

    model.travelParty = MockUtility.mockArray({
        params: params?.travelParty,
        defaultCount: 1,
        mockFunction: mockEnrollmentStatusAndEligibilityLogicModel
    }, false);

    return model;
}
