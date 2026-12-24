import { THROW_ERROR, TransformBoolean, TransformString } from "@udx-node/transform-decorators";
import { Exclude, Expose } from "class-transformer";
import { GuestEnrollmentStatusEnum } from "../../../enums/guest-enrollment-status.enum";
import { TransformGroupEnum } from "../../../enums/transform-groups.enum";
import { EnrollmentStatusResponseModel } from "../../api/biometric-self-enrollment-profile-operations/enrollment-status.response.model";

@Exclude()
export class EnrollmentStatusAndEligibilityControllerModel extends EnrollmentStatusResponseModel {
    @Expose()
    @TransformString("guestId", THROW_ERROR, [TransformGroupEnum.FROM_LOGIC])
    public guest_id: string;

    @Expose()
    @TransformString("status", THROW_ERROR, [TransformGroupEnum.FROM_LOGIC])
    public status: GuestEnrollmentStatusEnum;

    @Expose()
    @TransformString("biometricsProfileId", undefined, [TransformGroupEnum.FROM_LOGIC])
    public biometrics_profile_id?: string;

    @Expose()
    @TransformBoolean("inEnrollmentWindow", THROW_ERROR, [TransformGroupEnum.FROM_LOGIC])
    public in_enrollment_window: boolean;

    @Expose()
    @TransformString("enrollmentWindowStartDateTimeIso", undefined, [TransformGroupEnum.FROM_LOGIC])
    public enrollment_window_start_date_time?: string;

    @Expose()
    @TransformString("enrollmentWindowEndDateTimeIso", undefined, [TransformGroupEnum.FROM_LOGIC])
    public enrollment_window_end_date_time?: string;

    @Expose()
    @TransformString("entitlementValidFromDateTimeIso", undefined, [TransformGroupEnum.FROM_LOGIC])
    public entitlement_date_time?: string;

    @Expose()
    @TransformString("firstName", undefined, [TransformGroupEnum.FROM_LOGIC])
    public first_name?: string;

    @Expose()
    @TransformString("lastName", undefined, [TransformGroupEnum.FROM_LOGIC])
    public last_name?: string;
}
