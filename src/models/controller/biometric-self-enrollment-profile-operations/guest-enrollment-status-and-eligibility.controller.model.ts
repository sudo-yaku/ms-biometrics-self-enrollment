import { TransformObjectArray } from "@udx-node/transform-decorators";
import { Exclude, Expose, Type } from "class-transformer";
import { TransformGroupEnum } from "../../../enums/transform-groups.enum";
import { EnrollmentStatusAndEligibilityControllerModel } from "../../controller/biometric-self-enrollment-profile-operations/enrollment-status-and-eligibility.controller.model";

@Exclude()
export class GuestEnrollmentStatusAndEligibilityControllerModel extends EnrollmentStatusAndEligibilityControllerModel {
    @Expose()
    @TransformObjectArray(
        "travelParty",
        () => EnrollmentStatusAndEligibilityControllerModel,
        [],
        [TransformGroupEnum.FROM_LOGIC]
    )
    @Type(() => EnrollmentStatusAndEligibilityControllerModel)
    public travel_party: EnrollmentStatusAndEligibilityControllerModel[];
}
