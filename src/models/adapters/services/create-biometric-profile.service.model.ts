import { BiometricsIdentityProviderTypeEnum, CreateBiometricProfileRequestModel } from "@udx-node/ms-biometrics-connector";
import { THROW_ERROR, TransformEnumeration, TransformObjectArray, TransformString } from "@udx-node/transform-decorators";
import { Exclude, Expose, Type } from "class-transformer";
import { TransformGroupEnum } from "../../../enums/transform-groups.enum";
import { TemplatesServiceModel } from "./templates.service.model";

@Exclude()
export class CreateBiometricProfileServiceModel extends CreateBiometricProfileRequestModel {
    @Expose()
    @TransformString("enrolleeGuestId", THROW_ERROR, [TransformGroupEnum.FROM_MESSAGE])
    public guest_id: string;

    @Expose()
    @TransformEnumeration(
        "biometricsIdentityProviderType",
        BiometricsIdentityProviderTypeEnum,
        BiometricsIdentityProviderTypeEnum.NECIDMS,
        [TransformGroupEnum.FROM_MESSAGE]
    )
    public biometric_identity_provider_type: BiometricsIdentityProviderTypeEnum;

    @Expose()
    @TransformObjectArray("templates", () => TemplatesServiceModel, THROW_ERROR, [TransformGroupEnum.FROM_MESSAGE])
    @Type(() => TemplatesServiceModel)
    public templates: TemplatesServiceModel[];
}
