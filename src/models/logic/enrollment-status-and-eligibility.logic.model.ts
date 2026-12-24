import { THROW_ERROR, TransformBoolean, TransformString } from "@udx-node/transform-decorators";
import { Exclude, Expose } from "class-transformer";
import { GuestEnrollmentStatusEnum } from "../../enums/guest-enrollment-status.enum";
import { TransformGroupEnum } from "../../enums/transform-groups.enum";

@Exclude()
export class EnrollmentStatusAndEligibilityLogicModel {
    @Expose()
    @TransformString("guestOrMemberId", THROW_ERROR, [TransformGroupEnum.FROM_ENROLLMENT_STATUS_AND_ELIGIBILITY])
    public guestId: string;

    @Expose()
    @TransformString("enrollmentStatus.status", GuestEnrollmentStatusEnum.UNENROLLED, [TransformGroupEnum.FROM_ENROLLMENT_STATUS_AND_ELIGIBILITY])
    public status: GuestEnrollmentStatusEnum;

    @Expose()
    @TransformString("enrollmentStatus.biometricsProfileId", undefined, [TransformGroupEnum.FROM_ENROLLMENT_STATUS_AND_ELIGIBILITY])
    public biometricsProfileId?: string;

    @Expose()
    @TransformBoolean("enrollmentEligibility.inEnrollmentWindow", false, [TransformGroupEnum.FROM_ENROLLMENT_STATUS_AND_ELIGIBILITY])
    public inEnrollmentWindow: boolean;

    @Expose()
    @TransformString("enrollmentEligibility.enrollmentWindowStartDateTimeIso", undefined, [TransformGroupEnum.FROM_ENROLLMENT_STATUS_AND_ELIGIBILITY])
    public enrollmentWindowStartDateTimeIso?: string;

    @Expose()
    @TransformString("enrollmentEligibility.enrollmentWindowEndDateTimeIso", undefined, [TransformGroupEnum.FROM_ENROLLMENT_STATUS_AND_ELIGIBILITY])
    public enrollmentWindowEndDateTimeIso?: string;

    @Expose()
    @TransformString("enrollmentEligibility.entitlementValidFromDateTimeIso", undefined, [TransformGroupEnum.FROM_ENROLLMENT_STATUS_AND_ELIGIBILITY])
    public entitlementValidFromDateTimeIso?: string;

    @Expose()
    @TransformString("enrollmentEligibility.firstName", undefined, [TransformGroupEnum.FROM_ENROLLMENT_STATUS_AND_ELIGIBILITY])
    public firstName?: string;

    @Expose()
    @TransformString("enrollmentEligibility.lastName", undefined, [TransformGroupEnum.FROM_ENROLLMENT_STATUS_AND_ELIGIBILITY])
    public lastName?: string;
}
