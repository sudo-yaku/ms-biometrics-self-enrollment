import { THROW_ERROR, TransformObject } from "@udx-node/transform-decorators";
import { Exclude, Expose, Type } from "class-transformer";
import { TransformGroupEnum } from "../../enums/transform-groups.enum";
import { SelfEnrollmentMessageModel } from "../messages/self-enrollment.message.model";
import { SelfEnrollmentMessageMetadataModel } from "./self-enrollment-message-metadata.logic.model";

@Exclude()
export class SelfEnrollmentMessageLogicModel {
    @Expose()
    @TransformObject("eventEnvelope.message", () => SelfEnrollmentMessageModel, THROW_ERROR, [TransformGroupEnum.FROM_MESSAGE])
    @Type(() => SelfEnrollmentMessageModel)
    public selfEnrollmentMessage: SelfEnrollmentMessageModel;

    @Expose()
    @TransformObject("", () => SelfEnrollmentMessageMetadataModel, THROW_ERROR, [TransformGroupEnum.FROM_MESSAGE])
    @Type(() => SelfEnrollmentMessageMetadataModel)
    public metadata: SelfEnrollmentMessageMetadataModel;
}
