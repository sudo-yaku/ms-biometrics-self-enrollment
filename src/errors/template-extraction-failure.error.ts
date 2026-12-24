import { ValueValidationHttpBusinessError } from "@udx-node/base-server";
import { UdxErrorProblemEnum } from "../enums/udx-error-problem.enum";

export class TemplateExtractionFailureError extends ValueValidationHttpBusinessError {
    /**
     * Creates a 422 Unprocessable Entity error to indicate the Photo
     * Validation template failed to be extracted from the guest's photo.
     *
     * @param guestId enrollee's guest ID
     * @param error optional error to nest
     */
    public constructor(guestId: string, error?: unknown) {
        super({
            title: "Template extraction failure",
            detail: `Failed to extract template from photo of guest: ${guestId}`,
            problem: UdxErrorProblemEnum.TEMPLATE_EXTRACTION_FAILURE
        }, error);
    }
}
