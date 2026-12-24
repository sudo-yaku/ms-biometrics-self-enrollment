import { ConnectorMockUtility } from "@udx-node/base-connector";
import { StatusCodesErrorHandler, UdxHttpBusinessError, UnavailableHttpBusinessError } from "@udx-node/base-server";
import { ErrorHandlerPriorityEnum, ErrorHandlingUtility } from "@udx-node/error-handling";
import { LoggerMockUtility } from "@udx-node/logger";
import {
    EntitlementSearchQueryParamsRequestModel,
    mockGetEntitlementResponseModel,
    ResortTicketsConnector
} from "@udx-node/ms-resort-tickets-connector";
import { FieldsMockUtility } from "@udx-node/testing";
import { expect } from "chai";
import sinon from "sinon";
import { BiometricsSelfEnrollmentResortAreaCodeEnum } from "../../../enums/biometrics-self-enrollment-resort-area-code.enum";
import { ResortTicketsServiceAdapter } from "../resort-tickets.service.adapter";

ErrorHandlingUtility.configureUtility(LoggerMockUtility.logger(), {
    [ErrorHandlerPriorityEnum.LOW]: [
        [UdxHttpBusinessError, StatusCodesErrorHandler]
    ]
});

describe("[Adapter] ResortTicketsServiceAdapter", function() {
    describe("[Method] searchTickets", function() {
        let resortAreaCode: BiometricsSelfEnrollmentResortAreaCodeEnum;
        let params: EntitlementSearchQueryParamsRequestModel;

        context("[Success] Retrieves entitlements", function() {
            let response: any;
            let errorResponse: any;

            before(async function() {
                sinon.stub(ResortTicketsConnector.prototype, "searchTickets").resolves(ConnectorMockUtility.connectorResponseModel({
                    data: [mockGetEntitlementResponseModel()]
                }));
                resortAreaCode = BiometricsSelfEnrollmentResortAreaCodeEnum.UOR;
                params = { "visual-id": FieldsMockUtility.visualId() };

                try {
                    response = await ResortTicketsServiceAdapter.searchTickets(resortAreaCode, params);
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

        context("[Failure] The connector throws an UnavailableHttpBusinessError", function() {
            let errorResponse: any;

            before(async function() {
                sinon.stub(ResortTicketsConnector.prototype, "searchTickets").throws(new UnavailableHttpBusinessError({}));
                resortAreaCode = BiometricsSelfEnrollmentResortAreaCodeEnum.UOR;
                params = { "visual-id": FieldsMockUtility.visualId() };

                try {
                    await ResortTicketsServiceAdapter.searchTickets(resortAreaCode, params);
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
    });
});
