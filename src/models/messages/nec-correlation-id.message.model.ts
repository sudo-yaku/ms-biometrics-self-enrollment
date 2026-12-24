import { CorrelationResponseModel } from "@udx-node/nec-digital-platform-connector";
import { THROW_ERROR, TransformString } from "@udx-node/transform-decorators";
import { Exclude, Expose } from "class-transformer";
import { TransformGroupEnum } from "../../enums/transform-groups.enum";

@Exclude()
export class NecCorrelationIdMessageModel extends CorrelationResponseModel {
    @Expose()
    @TransformString("value", THROW_ERROR, [TransformGroupEnum.FROM_LOGIC])
    public value: string;
}
