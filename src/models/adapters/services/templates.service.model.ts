import {
    BiometricsIdentityProviderTemplateStatusEnum,
    BiometricsIdentityTemplateUriTypeEnum,
    BiometricsTemplateTypeEnum,
    TemplatesRequestModel
} from "@udx-node/ms-biometrics-connector";
import { THROW_ERROR, TransformEnumeration, TransformString } from "@udx-node/transform-decorators";
import { Exclude, Expose } from "class-transformer";
import { TransformGroupEnum } from "../../../enums/transform-groups.enum";
import { env } from "../../../env";

const typesRequiringAccompanyingUri = [
    BiometricsTemplateTypeEnum.IMAGEHQFC,
    BiometricsTemplateTypeEnum.NECFRFC
];

@Exclude()
export class TemplatesServiceModel extends TemplatesRequestModel {
    @Expose()
    @TransformEnumeration(
        (obj) => {
            const typeNecessitatesPresenceOfUri = typesRequiringAccompanyingUri.includes(obj.type as BiometricsTemplateTypeEnum);
            const definitelyThrowError = typeNecessitatesPresenceOfUri && !obj.uri;

            if (definitelyThrowError) {
                return;
            }

            return obj.type;
        },
        BiometricsTemplateTypeEnum,
        THROW_ERROR,
        [TransformGroupEnum.FROM_MESSAGE]
    )
    public type: BiometricsTemplateTypeEnum;

    @Expose()
    public quality_score?: number;

    @Expose()
    @TransformEnumeration("uriType", BiometricsIdentityTemplateUriTypeEnum, BiometricsIdentityTemplateUriTypeEnum.DATA, [TransformGroupEnum.FROM_MESSAGE])
    public uri_type: BiometricsIdentityTemplateUriTypeEnum;

    @Expose()
    @TransformString(
        ({ leadTpmGuestId }) => {
            const throwError = !leadTpmGuestId;

            if (throwError) {
                return "";
            }

            return `${env.apiName}:${env.environment}:${leadTpmGuestId}`;
        },
        THROW_ERROR,
        [TransformGroupEnum.FROM_MESSAGE]
    )
    public reference_id: string;

    @Expose()
    @TransformString("correlationId", undefined, [TransformGroupEnum.FROM_MESSAGE])
    public correlation_id?: string;

    @Expose()
    @TransformEnumeration("status", BiometricsIdentityProviderTemplateStatusEnum, undefined, [TransformGroupEnum.FROM_MESSAGE])
    public status?: BiometricsIdentityProviderTemplateStatusEnum;

    @Expose()
    @TransformString("uri", undefined, [TransformGroupEnum.FROM_MESSAGE])
    public uri?: string;
}
