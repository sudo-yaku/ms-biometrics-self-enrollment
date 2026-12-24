import { TransformObjectArray } from "@udx-node/transform-decorators";
import { Exclude, Expose, Type } from "class-transformer";
import { TransformGroupEnum } from "../../enums/transform-groups.enum";
import { EnrollmentStatusAndEligibilityLogicModel } from "./enrollment-status-and-eligibility.logic.model";

@Exclude()
export class GuestEnrollmentStatusAndEligibilityLogicModel extends EnrollmentStatusAndEligibilityLogicModel {
    @Expose()
    @TransformObjectArray(
        "travelParty",
        () => EnrollmentStatusAndEligibilityLogicModel,
        [],
        [TransformGroupEnum.FROM_TRAVEL_PARTY_ENROLLMENT_STATUS_AND_ELIGIBILITY]
    )
    @Type(() => EnrollmentStatusAndEligibilityLogicModel)
    public travelParty: EnrollmentStatusAndEligibilityLogicModel[];
}
