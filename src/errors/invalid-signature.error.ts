import { ValueValidationHttpBusinessError } from "@udx-node/base-server";
import { UdxErrorProblemEnum } from "../enums/udx-error-problem.enum";

export class InvalidSignatureError extends ValueValidationHttpBusinessError {
    public constructor(error?: unknown) {
        const options = {
            problem: UdxErrorProblemEnum.INVALID_SIGNATURE,
            title: "Signature Mismatch"
        };

        super(options, error);
    }
}
