import { Exclude, Expose } from "class-transformer";
import { GuestEnrollmentStatusEnum } from "../../../enums/guest-enrollment-status.enum";

@Exclude()
export class EnrollmentStatusRedisModel {
    @Expose()
    public guestId: string;

    @Expose()
    public status: GuestEnrollmentStatusEnum;
}
