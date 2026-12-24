import { FieldsMockUtility, MockListParamsType, MockModelParams, MockUtility } from "@udx-node/testing";
import { GuestEnrollmentStatusEnum } from "../../enums/guest-enrollment-status.enum";
import { EnrollmentStatusRedisModel } from "../../models/adapters/redis/enrollment-status.redis.model";
import { GuestEnrollmentStatusRedisModel } from "../../models/adapters/redis/guest-enrollment-status.redis.model";

export interface MockEnrollmentStatusRedisModelParams extends MockModelParams<EnrollmentStatusRedisModel> {
}

export function mockEnrollmentStatusRedisModel(params?: MockEnrollmentStatusRedisModelParams): EnrollmentStatusRedisModel {
    const model = MockUtility.mockModel(EnrollmentStatusRedisModel, params, {
        guestId: FieldsMockUtility.guestId(),
        status: GuestEnrollmentStatusEnum.UNENROLLED
    });

    return model;
}

export interface MockGuestEnrollmentStatusRedisModelParams extends MockModelParams<GuestEnrollmentStatusRedisModel> {
    travelParty?: MockListParamsType<MockEnrollmentStatusRedisModelParams>;
}

export function mockGuestEnrollmentStatusRedisModel(params?: MockGuestEnrollmentStatusRedisModelParams): GuestEnrollmentStatusRedisModel {
    const model = MockUtility.mockModel(GuestEnrollmentStatusRedisModel, params, {
        guestId: FieldsMockUtility.guestId(),
        status: GuestEnrollmentStatusEnum.UNENROLLED
    });

    model.travelParty = MockUtility.mockArray({
        params: params?.travelParty,
        defaultCount: 1,
        mockFunction: mockEnrollmentStatusRedisModel
    }, false);

    return model;
}
