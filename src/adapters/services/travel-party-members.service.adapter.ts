import { ConnectorResponseModel } from "@udx-node/base-connector";
import { ErrorHandlingUtility } from "@udx-node/error-handling";
import {
    TravelPartyMemberResponseModel,
    TravelPartyMembersConnector
} from "@udx-node/ms-travel-party-members-connector";
import { env } from "../../env";
import { TravelPartyNotFoundError } from "../../errors/travel-party-not-found.error";
import { logger } from "../../logger";

export class TravelPartyMembersServiceAdapter {
    private static readonly connector = new TravelPartyMembersConnector({
        ...env.service.travelPartyMembers,
        logger
    });

    /**
     * Retrieves the travel party members associated with the provided guest id
     *
     * @param guestId Unique identifier for guest profile associated with travel party
     * @param embed objects to embed into response
     * @returns Promise<TravelPartyMemberResponseModel[]>
     */
    public static async getTravelPartyByGuestId(guestId: string, embed?: string[]): Promise<TravelPartyMemberResponseModel[]> {
        const operationId = "TravelPartyMembersServiceAdapter.getTravelPartyByGuestId";
        logger.info(`${operationId}: Entered`, { guestId }, operationId);

        let response: ConnectorResponseModel<TravelPartyMemberResponseModel[]>;
        try {
            response = await this.connector.getTravelParty(guestId, embed);
        } catch (error) {
            throw ErrorHandlingUtility.logUdxError(error, "Failed to get travel party members", operationId, { additionalFields: { guestId } });
        }

        if (response.status !== 200 || !response.data?.length) {
            throw new TravelPartyNotFoundError(guestId);
        }

        return response.data;
    }
}
