import { FieldsMockUtility, MockModelParams, MockUtility } from "@udx-node/testing";
import { SelfEnrollmentMessageModel } from "../../models/messages/self-enrollment.message.model";
import { ImageS3KeyUtility } from "../../utilities/image-s3-key.utility";
import { MockExtractTemplateResponseModelParams } from "./extract-template-response.mock";

export interface MockSelfEnrollmentMessageModelParams extends MockModelParams<SelfEnrollmentMessageModel> {
    extractedTemplate?: MockExtractTemplateResponseModelParams;
}

export function mockSelfEnrollmentMessageModel(
    params?: MockSelfEnrollmentMessageModelParams
): SelfEnrollmentMessageModel {
    const enrolleeGuestId = params?.enrolleeGuestId ?? FieldsMockUtility.guestId();
    const mock = MockUtility.mockModel(SelfEnrollmentMessageModel, params, {
        leadTpmGuestId: FieldsMockUtility.guestId(),
        enrolleeGuestId,
        imageS3Key: ImageS3KeyUtility.deriveImageS3Key(enrolleeGuestId)
    });

    return mock;
}
