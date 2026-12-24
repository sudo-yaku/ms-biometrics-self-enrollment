import { ExtractTemplateResponseModel } from "@udx-node/nec-digital-platform-connector";
import { THROW_ERROR, TransformObject, TransformObjectArray, TransformString } from "@udx-node/transform-decorators";
import { Exclude, Expose, Type } from "class-transformer";
import { TransformGroupEnum } from "../../enums/transform-groups.enum";
import { NecCorrelationIdMessageModel } from "./nec-correlation-id.message.model";
import { NecErrorsMessageModel } from "./nec-errors.message.model";

@Exclude()
export class ExtractedTemplateMessageModel extends ExtractTemplateResponseModel {
    @Expose()
    @TransformObject("CorrelationId", () => NecCorrelationIdMessageModel, THROW_ERROR, [TransformGroupEnum.FROM_LOGIC])
    @Type(() => NecCorrelationIdMessageModel)
    public CorrelationId: NecCorrelationIdMessageModel;

    @Expose()
    @TransformString("Template", THROW_ERROR, [TransformGroupEnum.FROM_LOGIC])
    public Template: string;

    @Expose()
    @TransformObjectArray("Errors", () => NecErrorsMessageModel, undefined, [TransformGroupEnum.FROM_LOGIC])
    @Type(() => NecErrorsMessageModel)
    public Errors?: NecErrorsMessageModel[];
}
