import { THROW_ERROR, TransformString } from "@udx-node/transform-decorators";
import { Exclude, Expose } from "class-transformer";
import { TransformGroupEnum } from "../../enums/transform-groups.enum";

@Exclude()
export class SelfEnrollmentMessageModel {
    @Expose()
    @TransformString("leadTpmGuestId", THROW_ERROR, [TransformGroupEnum.FROM_LOGIC, TransformGroupEnum.FROM_MESSAGE])
    public leadTpmGuestId: string;

    @Expose()
    @TransformString("enrolleeGuestId", THROW_ERROR, [TransformGroupEnum.FROM_LOGIC, TransformGroupEnum.FROM_MESSAGE])
    public enrolleeGuestId: string;

    @Expose()
    @TransformString("imageS3Key", THROW_ERROR, [TransformGroupEnum.FROM_LOGIC, TransformGroupEnum.FROM_MESSAGE])
    public imageS3Key: string;
}
