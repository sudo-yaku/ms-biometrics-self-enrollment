import { ConnectorMockUtility, ConnectorResponseModel, NotFoundHttpError } from "@udx-node/base-connector";
import { StatusCodesErrorHandler, UdxHttpBusinessError } from "@udx-node/base-server";
import { ErrorHandlerPriorityEnum, ErrorHandlingUtility } from "@udx-node/error-handling";
import { LoggerMockUtility } from "@udx-node/logger";
import {
    CreateBiometricProfileRequestModel,
    GetBiometricProfileResponseModel,
    GetBiometricsOptOutResponseModel,
    mockGetBiometricProfileResponseModel,
    mockGetBiometricsOptOutResponseModel,
    MSBiometricsConnector
} from "@udx-node/ms-biometrics-connector";
import { FieldsMockUtility } from "@udx-node/testing";
import { expect } from "chai";
import sinon, { assert, SinonStub } from "sinon";
import { BiometricsSelfEnrollmentResortAreaCodeEnum } from "../../../enums/biometrics-self-enrollment-resort-area-code.enum";
import { mockCreateBiometricProfileServiceModel } from "../../../test-utilities/mocks/create-biometric-profile-service.mock";
import { BiometricsServiceAdapter } from "../biometrics.service.adapter";

const guestId = FieldsMockUtility.guestId();

ErrorHandlingUtility.configureUtility(LoggerMockUtility.logger(), {
    [ErrorHandlerPriorityEnum.LOW]: [
        [UdxHttpBusinessError, StatusCodesErrorHandler]
    ]
});

describe("[Adapter] BiometricsServiceAdapter", function() {
    describe("[Method] createBiometricProfile", function() {
        let createBiometricProfileStub: SinonStub;
        let createBiometricProfileRequest: CreateBiometricProfileRequestModel;
        let resortAreaCode: BiometricsSelfEnrollmentResortAreaCodeEnum;

        context("[Success] createBiometricProfile with no errors", function() {
            before(async function() {
                createBiometricProfileStub = sinon.stub(MSBiometricsConnector.prototype, "createBiometricProfile").resolves();
                createBiometricProfileRequest = mockCreateBiometricProfileServiceModel();
                resortAreaCode = BiometricsSelfEnrollmentResortAreaCodeEnum.UOR;
                await BiometricsServiceAdapter.createBiometricProfile(createBiometricProfileRequest, resortAreaCode);
            });

            after(function() {
                sinon.restore();
            });

            it("should call MsBiometricsServiceAdapter.createBiometricProfile with correct parameters", function() {
                expect(createBiometricProfileStub.args[0][0]).to.equal(createBiometricProfileRequest);
                expect(createBiometricProfileStub.args[0][1]).to.equal(resortAreaCode);
                expect(createBiometricProfileStub.args[0][2]).to.equal(createBiometricProfileRequest.templates[0].reference_id);
                expect(createBiometricProfileStub.args[0][3]).to.be.false;
            });
        });

        context("[Failure] createBiometricProfile returns error", function() {
            let err: Error;
            before(async function() {
                createBiometricProfileStub = sinon.stub(MSBiometricsConnector.prototype, "createBiometricProfile").rejects(new Error());
                createBiometricProfileRequest = mockCreateBiometricProfileServiceModel();
                resortAreaCode = BiometricsSelfEnrollmentResortAreaCodeEnum.UOR;
                err = await BiometricsServiceAdapter.createBiometricProfile(createBiometricProfileRequest, resortAreaCode).catch((error) => error);
            });

            after(function() {
                sinon.restore();
            });

            it("should throw error if failed", function() {
                expect(err).instanceof(Error);
            });
        });
    });

    describe("[Method] getBiometricProfileByProfileId", function() {
        let getBiometricProfileByProfileIdStub: SinonStub;
        let resortAreaCode: BiometricsSelfEnrollmentResortAreaCodeEnum;
        let biometricsProfileId: string;
        let presignedUrl: boolean;
        let connectorResponse: ConnectorResponseModel<GetBiometricProfileResponseModel>;

        context("[Success] getBiometricProfileByProfileId with no errors", function() {
            before(async function() {
                connectorResponse = {
                    status: 200,
                    headers: {},
                    data: mockGetBiometricProfileResponseModel()
                };
                getBiometricProfileByProfileIdStub = sinon.stub(MSBiometricsConnector.prototype, "getBiometricProfileByProfileId").resolves(connectorResponse);
                resortAreaCode = BiometricsSelfEnrollmentResortAreaCodeEnum.UOR;
                biometricsProfileId = "test-id";
                presignedUrl = true;
                await BiometricsServiceAdapter.getBiometricProfileByProfileId(resortAreaCode, biometricsProfileId, presignedUrl);
            });

            after(function() {
                sinon.restore();
            });

            it("should call MsBiometricsServiceAdapter.getBiometricProfileByProfileId with correct parameters", function() {
                assert.calledWithExactly(getBiometricProfileByProfileIdStub, resortAreaCode, biometricsProfileId, presignedUrl);
            });
        });

        context("[Failure] getBiometricProfileByProfileId returns error", function() {
            let err: Error;
            before(async function() {
                getBiometricProfileByProfileIdStub = sinon.stub(MSBiometricsConnector.prototype, "getBiometricProfileByProfileId").rejects(new Error());
                resortAreaCode = BiometricsSelfEnrollmentResortAreaCodeEnum.UOR;
                biometricsProfileId = "test-id";
                err = await BiometricsServiceAdapter.getBiometricProfileByProfileId(resortAreaCode, biometricsProfileId).catch((error) => error);
            });

            after(function() {
                sinon.restore();
            });

            it("should throw error if failed", function() {
                expect(err).instanceof(Error);
            });
        });
    });

    describe("[Method] getGuestBiometricsOptOut", function() {
        let getGuestBiometricsOptOutStub: SinonStub;
        let response: GetBiometricsOptOutResponseModel | null;
        let errorResponse: any;

        context("[Success] Guest has an opt-out record", function() {
            before(async function() {
                getGuestBiometricsOptOutStub = sinon.stub(MSBiometricsConnector.prototype, "getGuestBiometricsOptOut").resolves(
                    ConnectorMockUtility.connectorResponseModel({ data: mockGetBiometricsOptOutResponseModel() })
                );

                try {
                    response = await BiometricsServiceAdapter.getGuestBiometricsOptOut(guestId, BiometricsSelfEnrollmentResortAreaCodeEnum.UOR);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.restore();
            });

            it("should return the opt-out record", function() {
                assert.calledOnce(getGuestBiometricsOptOutStub);
                expect(response).to.exist;
            });

            it("should not return an error response", function() {
                expect(errorResponse).to.be.undefined;
            });
        });

        context("[Success] Guest has no opt-out record (404)", function() {
            before(async function() {
                getGuestBiometricsOptOutStub = sinon.stub(MSBiometricsConnector.prototype, "getGuestBiometricsOptOut").throws(
                    new NotFoundHttpError("No opt-out record found")
                );

                try {
                    response = await BiometricsServiceAdapter.getGuestBiometricsOptOut(guestId, BiometricsSelfEnrollmentResortAreaCodeEnum.UOR);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.restore();
            });

            it("should return null", function() {
                expect(response).to.be.null;
            });

            it("should not return an error response", function() {
                expect(errorResponse).to.be.undefined;
            });
        });

        context("[Failure] The connector throws an unexpected error", function() {
            before(async function() {
                getGuestBiometricsOptOutStub = sinon.stub(MSBiometricsConnector.prototype, "getGuestBiometricsOptOut").rejects(new Error("Unexpected error"));

                try {
                    response = await BiometricsServiceAdapter.getGuestBiometricsOptOut(guestId, BiometricsSelfEnrollmentResortAreaCodeEnum.UOR);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.restore();
            });

            it("should re-throw the error", function() {
                expect(errorResponse).to.be.an.instanceOf(Error);
            });
        });
    });

    describe("[Method] getBiometricProfileByGuestId", function() {
        let getBiometricProfileByGuestIdStub: SinonStub;
        let resortAreaCode: BiometricsSelfEnrollmentResortAreaCodeEnum;
        let ifNoneMatch: string;
        let presignedUrl: boolean;
        let response: any;
        let errorResponse: any;

        context("[Success] Retrieves biometric profile by guestId", function() {
            before(async function() {
                getBiometricProfileByGuestIdStub = sinon.stub(MSBiometricsConnector.prototype, "getBiometricProfileByGuestId").resolves(ConnectorMockUtility.connectorResponseModel({
                    data: mockGetBiometricProfileResponseModel()
                }));
                resortAreaCode = BiometricsSelfEnrollmentResortAreaCodeEnum.UOR;
                ifNoneMatch = "test";
                presignedUrl = true;

                try {
                    response = await BiometricsServiceAdapter.getBiometricProfileByGuestId(resortAreaCode, guestId, ifNoneMatch, presignedUrl);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.restore();
            });

            it("should return a response", function() {
                assert.calledOnce(getBiometricProfileByGuestIdStub);
                expect(response).to.exist;
            });

            it("should not return an error response", function() {
                expect(errorResponse).to.be.undefined;
            });
        });

        context("[Failure] The connector throws a NotFoundHttpError", function() {
            before(async function() {
                sinon.stub(MSBiometricsConnector.prototype, "getBiometricProfileByGuestId").throws(new NotFoundHttpError("Stubbed adapter method rejection"));
                resortAreaCode = BiometricsSelfEnrollmentResortAreaCodeEnum.UOR;

                try {
                    await BiometricsServiceAdapter.getBiometricProfileByGuestId(resortAreaCode, guestId);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.restore();
            });

            it("Re-throws the NotFoundHttpError", function() {
                expect(errorResponse).to.be.an.instanceOf(NotFoundHttpError);
            });
        });
    });
});
