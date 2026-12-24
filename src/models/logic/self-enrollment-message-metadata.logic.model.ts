import { THROW_ERROR, TransformEnumeration, TransformString } from "@udx-node/transform-decorators";
import { Exclude, Expose } from "class-transformer";
import { BiometricsSelfEnrollmentResortAreaCodeEnum } from "../../enums/biometrics-self-enrollment-resort-area-code.enum";
import { TransformGroupEnum } from "../../enums/transform-groups.enum";

@Exclude()
export class SelfEnrollmentMessageMetadataModel {
    @Expose()
    @TransformEnumeration("convertedResortAreaCode", BiometricsSelfEnrollmentResortAreaCodeEnum, THROW_ERROR, [TransformGroupEnum.FROM_MESSAGE])
    public resortAreaCode: BiometricsSelfEnrollmentResortAreaCodeEnum;

    @Expose()
    @TransformString("headers.producer_correlation_id", undefined, [TransformGroupEnum.FROM_MESSAGE])
    public producerCorrelationId: BiometricsSelfEnrollmentResortAreaCodeEnum;

    @Expose()
    @TransformString("eventEnvelope.class", THROW_ERROR, [TransformGroupEnum.FROM_MESSAGE])
    public class: string;

    @Expose()
    @TransformString("eventEnvelope.data_domain", THROW_ERROR, [TransformGroupEnum.FROM_MESSAGE])
    public dataDomain: string;

    @Expose()
    @TransformString("eventEnvelope.data_source", THROW_ERROR, [TransformGroupEnum.FROM_MESSAGE])
    public dataSource: string;

    @Expose()
    @TransformString("eventEnvelope.event_type", THROW_ERROR, [TransformGroupEnum.FROM_MESSAGE])
    public eventType: string;

    @Expose()
    @TransformString("eventEnvelope.primary_key_alias", THROW_ERROR, [TransformGroupEnum.FROM_MESSAGE])
    public primaryKeyAlias: string;

}
