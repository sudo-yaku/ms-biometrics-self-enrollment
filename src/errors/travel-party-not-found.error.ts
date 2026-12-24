import { NotFoundHttpBusinessError } from "@udx-node/base-server";
import { UdxErrorProblemEnum } from "../enums/udx-error-problem.enum";

export class TravelPartyNotFoundError extends NotFoundHttpBusinessError {
    /**
     * Creates a 404 Unprocessable Entity error to indicate the guest is
     * ineligible for enrollment in Photo Validation at this time.
     *
     * @param guestId enrollee's guest ID
     * @param detail context that will be appended with `guestId`
     * @param error optional error to nest
     */
    public constructor(guestId: string, error?: unknown) {
        super({
            title: "Travel party not found",
            detail: `No travel party found with guest ID ${guestId}`,
            problem: UdxErrorProblemEnum.TRAVEL_PARTY_NOT_FOUND
        }, error);
    }
}
