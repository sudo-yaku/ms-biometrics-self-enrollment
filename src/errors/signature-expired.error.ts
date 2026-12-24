import { ValueValidationHttpBusinessError } from "@udx-node/base-server";
import { UdxErrorProblemEnum } from "../enums/udx-error-problem.enum";

export class SignatureExpiredError extends ValueValidationHttpBusinessError {
    public constructor(error?: unknown) {
        const options = {
            problem: UdxErrorProblemEnum.SIGNATURE_EXPIRED,
            title: "Signature Expired"
        };

        super(options, error);
    }
}
