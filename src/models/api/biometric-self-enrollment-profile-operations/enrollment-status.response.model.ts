import { Exclude, Expose } from "class-transformer";
import { GuestEnrollmentStatusEnum } from "../../../enums/guest-enrollment-status.enum";

@Exclude()
export class EnrollmentStatusResponseModel {
    @Expose()
    public guest_id: string;

    @Expose()
    public status: GuestEnrollmentStatusEnum;

    @Expose()
    public biometrics_profile_id?: string;

    @Expose()
    public in_enrollment_window: boolean;

    @Expose()
    public enrollment_window_start_date_time?: string;

    @Expose()
    public enrollment_window_end_date_time?: string;

    @Expose()
    public entitlement_date_time?: string;

    @Expose()
    public first_name?: string;

    @Expose()
    public last_name?: string;
}
