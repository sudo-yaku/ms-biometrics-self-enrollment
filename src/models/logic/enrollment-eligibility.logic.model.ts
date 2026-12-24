import { THROW_ERROR, TransformBoolean, TransformString } from "@udx-node/transform-decorators";
import { Exclude, Expose } from "class-transformer";
import { TransformGroupEnum } from "../../enums/transform-groups.enum";

@Exclude()
export class EnrollmentEligibilityLogicModel {
    @Expose()
    @TransformBoolean("inEnrollmentWindow", THROW_ERROR, [TransformGroupEnum.FROM_ENROLLMENT_ELIGIBILITY])
    public inEnrollmentWindow: boolean;

    @Expose()
    @TransformString("enrollmentWindowStartDateTimeIso", THROW_ERROR, [TransformGroupEnum.FROM_ENROLLMENT_ELIGIBILITY])
    public enrollmentWindowStartDateTimeIso: string;

    @Expose()
    @TransformString("entitlement.validity.valid_through_datetime", THROW_ERROR, [TransformGroupEnum.FROM_ENROLLMENT_ELIGIBILITY])
    public enrollmentWindowEndDateTimeIso: string;

    @Expose()
    @TransformString("entitlement.validity.valid_from_datetime", THROW_ERROR, [TransformGroupEnum.FROM_ENROLLMENT_ELIGIBILITY])
    public entitlementValidFromDateTimeIso: string;

    @Expose()
    @TransformString("travelPartyMember.contact.first", undefined, [TransformGroupEnum.FROM_ENROLLMENT_ELIGIBILITY])
    public firstName?: string;

    @Expose()
    @TransformString("travelPartyMember.contact.last", undefined, [TransformGroupEnum.FROM_ENROLLMENT_ELIGIBILITY])
    public lastName?: string;
}
