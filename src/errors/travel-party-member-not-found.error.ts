import { NotFoundHttpBusinessError } from "@udx-node/base-server";
import { UdxErrorProblemEnum } from "../enums/udx-error-problem.enum";

export class TravelPartyMemberNotFoundError extends NotFoundHttpBusinessError {
    public constructor(memberId: string, guestId: string, error?: unknown) {
        super({
            title: "Travel party member not found",
            detail: `Failed to find member with ID ${memberId} in travel party for guest ID ${guestId}`,
            problem: UdxErrorProblemEnum.TRAVEL_PARTY_MEMBER_NOT_FOUND,
            invalid_params: [
                {
                    field: "member_id",
                    rule: "Must be a travel party member",
                    rule_code: [UdxErrorProblemEnum.TRAVEL_PARTY_MEMBER_NOT_FOUND]
                }
            ]
        }, error);
    }
}
