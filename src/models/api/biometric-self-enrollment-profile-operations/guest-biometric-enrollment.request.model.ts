import { IsNotBlank } from "@udx-node/validation-decorators";
import { Exclude, Expose } from "class-transformer";
import { IsDefined, IsNotEmpty, IsOptional } from "class-validator";

@Exclude()
export class GuestBiometricEnrollmentRequestModel {
    @Expose()
    @IsDefined()
    @IsNotEmpty()
    public photo: string;

    @Expose()
    @IsOptional()
    @IsNotBlank()
    public member_id?: string;
}
