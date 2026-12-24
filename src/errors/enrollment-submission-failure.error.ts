import { UnknownHttpBusinessError } from "@udx-node/base-server";
import { UdxErrorProblemEnum } from "../enums/udx-error-problem.enum";

export class EnrollmentSubmissionFailureError extends UnknownHttpBusinessError {
    /**
     * Creates a 500 Internal Server Error to indicate a failure to submit the
     * enrollment in Photo Validation.
     *
     * @param guestId enrollee's guest ID
     * @param error optional error to nest
     */
    public constructor(guestId: string, error?: unknown) {
        super({
            title: "Enrollment submission failure",
            detail: `Unable to enroll guest with ID ${guestId}`,
            problem: UdxErrorProblemEnum.ENROLLMENT_SUBMISSION_FAILURE
        }, error);
    }
}
