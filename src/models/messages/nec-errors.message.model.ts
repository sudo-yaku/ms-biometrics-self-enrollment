import { NecErrorResponseModel } from "@udx-node/nec-digital-platform-connector";
import { TransformNumber, TransformString } from "@udx-node/transform-decorators";
import { Exclude, Expose } from "class-transformer";
import { TransformGroupEnum } from "../../enums/transform-groups.enum";

@Exclude()
export class NecErrorsMessageModel extends NecErrorResponseModel {
    @Expose()
    @TransformNumber("code", undefined, [TransformGroupEnum.FROM_LOGIC])
    public code?: number;

    @Expose()
    @TransformString("description", undefined, [TransformGroupEnum.FROM_LOGIC])
    public description?: string;

    @Expose()
    @TransformString("name", undefined, [TransformGroupEnum.FROM_LOGIC])
    public name?: string;

}
