import { ValueValidationHttpBusinessError } from "@udx-node/base-server";
import { UdxErrorProblemEnum } from "../enums/udx-error-problem.enum";

export class IneligibleForEnrollmentError extends ValueValidationHttpBusinessError {
    /**
     * Creates a 422 Unprocessable Entity error to indicate the guest is
     * ineligible for enrollment in Photo Validation at this time.
     *
     * @param guestId enrollee's guest ID
     * @param detail context that will be appended with `guestId`
     * @param error optional error to nest
     */
    public constructor(guestId: string, detail?: string, error?: unknown) {
        /* istanbul ignore next */
        const detailPrefix = detail
            || "Guest is ineligible for enrollment in Photo Validation at this time";

        super({
            title: "Ineligible for enrollment",
            detail: `${detailPrefix}: ${guestId}`,
            problem: UdxErrorProblemEnum.INELIGIBLE_FOR_ENROLLMENT
        }, error);
    }
}
