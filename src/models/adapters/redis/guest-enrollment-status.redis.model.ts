import { Exclude, Expose, Type } from "class-transformer";
import { EnrollmentStatusRedisModel } from "./enrollment-status.redis.model";

@Exclude()
export class GuestEnrollmentStatusRedisModel extends EnrollmentStatusRedisModel {
    @Expose()
    @Type(() => EnrollmentStatusRedisModel)
    public travelParty: EnrollmentStatusRedisModel[];
}
