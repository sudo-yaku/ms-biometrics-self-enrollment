import { Exclude, Expose, Type } from "class-transformer";
import { EnrollmentStatusResponseModel } from "./enrollment-status.response.model";

@Exclude()
export class GuestEnrollmentStatusResponseModel extends EnrollmentStatusResponseModel {
    @Expose()
    @Type(() => EnrollmentStatusResponseModel)
    public travel_party: EnrollmentStatusResponseModel[];
}
