import { TransformString } from "@udx-node/transform-decorators";
import { Exclude, Expose } from "class-transformer";
import { GuestEnrollmentStatusEnum } from "../../enums/guest-enrollment-status.enum";
import { TransformGroupEnum } from "../../enums/transform-groups.enum";

@Exclude()
export class EnrollmentStatusLogicModel {
    @Expose()
    @TransformString("status", GuestEnrollmentStatusEnum.UNENROLLED, [TransformGroupEnum.FROM_ENROLLMENT_STATUS])
    public status: GuestEnrollmentStatusEnum;

    @Expose()
    @TransformString("biometricsProfileId", "", [TransformGroupEnum.FROM_ENROLLMENT_STATUS])
    public biometricsProfileId?: string;
}
