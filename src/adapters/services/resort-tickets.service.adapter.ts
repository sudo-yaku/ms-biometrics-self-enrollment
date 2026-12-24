import { ConnectorResponseModel } from "@udx-node/base-connector";
import { ErrorHandlingUtility } from "@udx-node/error-handling";
import {
    EntitlementSearchQueryParamsRequestModel,
    GetEntitlementResponseModel,
    ResortTicketsConnector
} from "@udx-node/ms-resort-tickets-connector";
import { BiometricsSelfEnrollmentResortAreaCodeEnum } from "../../enums/biometrics-self-enrollment-resort-area-code.enum";
import { env } from "../../env";
import { logger } from "../../logger";

/**
 * Service adapter for ms-resort-tickets
 */
export class ResortTicketsServiceAdapter {
    private static readonly resortTicketsConnector: ResortTicketsConnector = new ResortTicketsConnector({
        ...env.service.resortTickets,
        logger
    });

    /**
     * Search for tickets using one or more query string parameters.
     * This method guarantees at least one entitlement in the response array.
     *
     * @param resortAreaCode the resort area code
     * @param searchParams the entitlement search query parameters
     * @returns the list of found entitlements
     */
    public static async searchTickets(
        resortAreaCode: BiometricsSelfEnrollmentResortAreaCodeEnum,
        searchParams: EntitlementSearchQueryParamsRequestModel
    ): Promise<GetEntitlementResponseModel[]> {
        const operationId = "ResortTicketsServiceAdapter.searchTickets";
        logger.info(`${operationId}: Entered`, { resortAreaCode, searchParams }, operationId);

        let response: ConnectorResponseModel<GetEntitlementResponseModel[]>;

        try {
            response = await this.resortTicketsConnector.searchTickets(resortAreaCode, searchParams);
        } catch (error) {
            throw ErrorHandlingUtility.logUdxError(error, `An error occurred retrieving the entitlements for the given guestId: ${searchParams["guest-id"]}`, operationId, { additionalFields: { resortAreaCode, searchParams } });
        }

        return response.data;
    }
}
