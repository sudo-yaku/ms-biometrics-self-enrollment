import { ConnectorMockUtility, UdxHttpError, WebErrorHandler } from "@udx-node/base-connector";
import { NotFoundHttpBusinessError, StatusCodesErrorHandler, UdxHttpBusinessError, UnavailableHttpBusinessError } from "@udx-node/base-server";
import { ErrorHandlerPriorityEnum, ErrorHandlingUtility } from "@udx-node/error-handling";
import { LoggerMockUtility } from "@udx-node/logger";
import {
    TravelPartyMembersConnector,
    TravelPartyMembersCrudMockUtility
} from "@udx-node/ms-travel-party-members-connector";
import { FieldsMockUtility } from "@udx-node/testing";
import { expect } from "chai";
import sinon from "sinon";
import { TravelPartyMembersServiceAdapter } from "../travel-party-members.service.adapter";

const guestId = FieldsMockUtility.guestId();
const memberId = FieldsMockUtility.guestId();

ErrorHandlingUtility.configureUtility(LoggerMockUtility.logger(), {
    [ErrorHandlerPriorityEnum.LOW]: [
        [UdxHttpBusinessError, StatusCodesErrorHandler]
    ],
    [ErrorHandlerPriorityEnum.MEDIUM]: [
        [UdxHttpError, WebErrorHandler]
    ]
});

describe("[Adapter] TravelPartyMembersServiceAdapter", function() {
    describe("[Method] GetTravelPartyByGuestId", function() {
        context("[Success] Retrieves travel party members", function() {
            let response: any;
            let errorResponse: any;

            before(async function() {
                sinon.stub(TravelPartyMembersConnector.prototype, "getTravelParty").resolves(ConnectorMockUtility.connectorResponseModel({
                    data: [TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel()]
                }));

                try {
                    response = await TravelPartyMembersServiceAdapter.getTravelPartyByGuestId(guestId);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.restore();
            });

            it("should return a response", function() {
                expect(response).to.exist;
            });

            it("should not return an error response", function() {
                expect(errorResponse).to.be.undefined;
            });
        });

        context("[Failure] Service returns Service Unavailable Error", function() {
            let errorResponse: any;

            before(async function() {
                sinon.stub(TravelPartyMembersConnector.prototype, "getTravelParty").throws(new UnavailableHttpBusinessError({}));

                try {
                    await TravelPartyMembersServiceAdapter.getTravelPartyByGuestId(guestId);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.restore();
            });

            it("should return a 503 status code", function() {
                expect(errorResponse.serviceErrorCode).to.equal(503);
            });
        });

        context("[Failure] Service returns status code 404", function() {
            let errorResponse: any;

            before(async function() {
                sinon.stub(TravelPartyMembersConnector.prototype, "getTravelParty").resolves(ConnectorMockUtility.connectorResponseModel({
                    data: [],
                    status: 404
                }));

                try {
                    await TravelPartyMembersServiceAdapter.getTravelPartyByGuestId(guestId);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.restore();
            });

            it("should throw an error", function() {
                expect(errorResponse).to.be.instanceOf(NotFoundHttpBusinessError);
            });
        });

        context("[Failure] Service returns an empty array", function() {
            let errorResponse: any;

            before(async function() {
                sinon.stub(TravelPartyMembersConnector.prototype, "getTravelParty").resolves(ConnectorMockUtility.connectorResponseModel({
                    data: []
                }));

                try {
                    await TravelPartyMembersServiceAdapter.getTravelPartyByGuestId(guestId);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.restore();
            });

            it("should throw an error", function() {
                expect(errorResponse).to.be.instanceOf(NotFoundHttpBusinessError);
            });
        });
    });
});
