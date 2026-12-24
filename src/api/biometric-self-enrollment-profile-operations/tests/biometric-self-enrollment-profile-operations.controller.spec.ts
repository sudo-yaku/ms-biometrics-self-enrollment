import { UdxHttpError, WebErrorHandler } from "@udx-node/base-connector";
import { StatusCodesErrorHandler, TooManyRequestsHttpBusinessError, UdxHttpBusinessError } from "@udx-node/base-server";
import { ErrorHandlerPriorityEnum, ErrorHandlingUtility } from "@udx-node/error-handling";
import { LoggerMockUtility } from "@udx-node/logger";
import { RequestContext } from "@udx-node/request-context";
import { FieldsMockUtility } from "@udx-node/testing";
import { TransformUtility, UdxTransformationError } from "@udx-node/transform-decorators";
import { UdxValidationError, ValidationErrorHandler } from "@udx-node/validation-decorators";
import { expect } from "chai";
import sinon, { SinonSpy, SinonStub } from "sinon";
import supertest from "supertest";
import { httpServer } from "../../../apps/ms-biometrics-self-enrollment/app";
import { BiometricsSelfEnrollmentResortAreaCodeEnum } from "../../../enums/biometrics-self-enrollment-resort-area-code.enum";
import { GuestEnrollmentStatusEnum } from "../../../enums/guest-enrollment-status.enum";
import { UdxErrorProblemEnum } from "../../../enums/udx-error-problem.enum";
import { InvalidSignatureError } from "../../../errors/invalid-signature.error";
import { SignatureExpiredError } from "../../../errors/signature-expired.error";
import { GuestBiometricEnrollmentRequestModel } from "../../../models/api/biometric-self-enrollment-profile-operations/guest-biometric-enrollment.request.model";
import { GuestEnrollmentStatusAndEligibilityControllerModel } from "../../../models/controller/biometric-self-enrollment-profile-operations/guest-enrollment-status-and-eligibility.controller.model";
import { GuestEnrollmentStatusAndEligibilityLogicModel } from "../../../models/logic/guest-enrollment-status-and-eligibility.logic.model";
import { mockGuestBiometricEnrollmentRequestModel } from "../../../test-utilities/mocks/guest-biometric-enrollment-request.mock";
import { mockGuestEnrollmentStatusAndEligibilityLogicModel } from "../../../test-utilities/mocks/guest-enrollment-status-and-eligibility-logic.mock";
import { RateLimitingUtility } from "../../../utilities/rate-limiting.utility";
import { SignatureValidationUtility } from "../../../utilities/signature-validation.utility";
import { GetGuestEnrollmentStatusAndEligibilityService } from "../get-guest-enrollment-status-and-eligibility.service";
import { SelfEnrollmentService } from "../self-enrollment.service";

const appTest = supertest(httpServer.app);
const guestId = FieldsMockUtility.guestId();
const memberId = FieldsMockUtility.guestId();
const resortAreaCode = BiometricsSelfEnrollmentResortAreaCodeEnum.UOR;

ErrorHandlingUtility.configureUtility(LoggerMockUtility.logger(), {
    [ErrorHandlerPriorityEnum.LOW]: [
        [UdxHttpBusinessError, StatusCodesErrorHandler],
        [UdxHttpError, WebErrorHandler]
    ],
    [ErrorHandlerPriorityEnum.MEDIUM]: [
        [UdxValidationError, ValidationErrorHandler]
    ]
});

const correlationId = `unit-test:${FieldsMockUtility.correlationId()}`;
const signature = "signature";
const timestamp = "timestamp";

describe("[Controller] BiometricSelfEnrollmentProfileOperationsController", function() {
    describe("[GET] getGuestEnrollmentStatus /guests/{guest-id}/biometrics-self-enrollment-status", function() {
        let rateLimitingUtilityStub: SinonStub;
        let signatureValidationUtilityStub: SinonStub;
        let serviceStub: SinonStub;
        let createModelSpy: SinonSpy;

        before(function() {
            rateLimitingUtilityStub = sinon.stub(RateLimitingUtility, "rateLimitLastRequest");
            signatureValidationUtilityStub = sinon.stub(SignatureValidationUtility, "validateAuthenticityAndAge").returns();
            serviceStub = sinon.stub(GetGuestEnrollmentStatusAndEligibilityService, "deriveForGuestAndTravelParty");
            sinon.stub(RequestContext, "correlationId").value(correlationId);
            sinon.stub(RequestContext, "resortAreaCode").value("unit test");
            createModelSpy = sinon.spy(TransformUtility, "createModel");
        });

        after(function() {
            sinon.restore();
        });

        context("[200] Enough time has passed since the last request, if any, with this guest ID and the signature is valid", function() {
            let response: any;
            let mock: GuestEnrollmentStatusAndEligibilityLogicModel;

            before(async function() {
                rateLimitingUtilityStub.resolves();
                mock = mockGuestEnrollmentStatusAndEligibilityLogicModel({
                    guestId: "leadTpmGuestId",
                    inEnrollmentWindow: true,
                    biometricsProfileId: "leadTpmBiometricsProfileId",
                    enrollmentWindowStartDateTimeIso: "leadTpmEnrollmentWindowStartDateTimeIso",
                    enrollmentWindowEndDateTimeIso: "leadTpmEnrollmentWindowEndDateTimeIso",
                    entitlementValidFromDateTimeIso: "leadTpmEntitlementValidFromDateTimeIso",
                    firstName: "leadTpmFirstName",
                    lastName: "leadTpmLastName",
                    travelParty: [{
                        guestId: "tpm1GuestId",
                        inEnrollmentWindow: false,
                        biometricsProfileId: "tpm1BiometricsProfileId",
                        enrollmentWindowStartDateTimeIso: "tpm1EnrollmentWindowStartDateTimeIso",
                        enrollmentWindowEndDateTimeIso: "tpm1EnrollmentWindowEndDateTimeIso",
                        entitlementValidFromDateTimeIso: "tpm1EntitlementValidFromDateTimeIso",
                        firstName: "tpm1FirstName",
                        lastName: "tpm1LastName"
                    }]
                });
                serviceStub.resolves(mock);

                response = await appTest
                    .get(`/guests/${guestId}/biometrics-self-enrollment-status`)
                    .set("x-resort-area-code", resortAreaCode)
                    .set("signature", signature)
                    .set("timestamp", timestamp)
                    .set("Content-Type", "application/json");
            });

            after(function() {
                sinon.reset();
            });

            it("Checks last request timestamp for rate limiting", function() {
                expect(rateLimitingUtilityStub.called).to.be.true;
            });

            it("Checks signature for authenticity and age", function() {
                expect(signatureValidationUtilityStub.args[0][0]).to.equal(guestId);
                expect(signatureValidationUtilityStub.args[0][1]).to.equal(timestamp);
                expect(signatureValidationUtilityStub.args[0][2]).to.equal(signature);
            });

            it("Maps service return value to response body", function() {
                const responseBody: GuestEnrollmentStatusAndEligibilityControllerModel = response.body;
                const statusEnum = Object.keys(GuestEnrollmentStatusEnum);

                expect(responseBody.guest_id)
                    .to.equal(mock.guestId)
                    .and.be.a("string");
                expect(responseBody.status)
                    .to.equal(mock.status)
                    .and.be.oneOf(statusEnum);
                expect(responseBody.biometrics_profile_id)
                    .to.equal(mock.biometricsProfileId)
                    .and.be.a("string");
                expect(responseBody.in_enrollment_window)
                    .to.equal(mock.inEnrollmentWindow)
                    .and.be.a("boolean");
                expect(responseBody.enrollment_window_start_date_time)
                    .to.equal(mock.enrollmentWindowStartDateTimeIso)
                    .and.be.a("string");
                expect(responseBody.enrollment_window_end_date_time)
                    .to.equal(mock.enrollmentWindowEndDateTimeIso)
                    .and.be.a("string");
                expect(responseBody.entitlement_date_time)
                    .to.equal(mock.entitlementValidFromDateTimeIso)
                    .and.be.a("string");
                expect(responseBody.first_name)
                    .to.equal(mock.firstName)
                    .and.be.a("string");
                expect(responseBody.last_name)
                    .to.equal(mock.lastName)
                    .and.be.a("string");

                const responseBodyTpm1 = responseBody.travel_party[0];
                const tpm1Mock = mock.travelParty[0];

                expect(responseBodyTpm1.guest_id)
                    .to.equal(tpm1Mock.guestId)
                    .and.be.a("string");
                expect(responseBodyTpm1.status)
                    .to.equal(tpm1Mock.status)
                    .and.be.oneOf(statusEnum);
                expect(responseBodyTpm1.biometrics_profile_id)
                    .to.equal(tpm1Mock.biometricsProfileId)
                    .and.be.a("string");
                expect(responseBodyTpm1.in_enrollment_window)
                    .to.equal(tpm1Mock.inEnrollmentWindow)
                    .and.be.a("boolean");
                expect(responseBodyTpm1.enrollment_window_start_date_time)
                    .to.equal(tpm1Mock.enrollmentWindowStartDateTimeIso)
                    .and.be.a("string");
                expect(responseBodyTpm1.enrollment_window_end_date_time)
                    .to.equal(tpm1Mock.enrollmentWindowEndDateTimeIso)
                    .and.be.a("string");
                expect(responseBodyTpm1.entitlement_date_time)
                    .to.equal(tpm1Mock.entitlementValidFromDateTimeIso)
                    .and.be.a("string");
                expect(responseBodyTpm1.first_name)
                    .to.equal(tpm1Mock.firstName)
                    .and.be.a("string");
                expect(responseBodyTpm1.last_name)
                    .to.equal(tpm1Mock.lastName)
                    .and.be.a("string");
            });

            it("Sets the HTTP response status code to 200", function() {
                expect(response.statusCode).to.equal(200);
            });
        });

        context("[400] The signature header is missing", function() {
            let response: any;

            before(async function() {
                rateLimitingUtilityStub.resolves();
                serviceStub.resolves();

                response = await appTest
                    .get(`/guests/${guestId}/biometrics-self-enrollment-status`)
                    .set("x-resort-area-code", resortAreaCode)
                    .set("timestamp", timestamp)
                    .set("Content-Type", "application/json");
            });

            after(function() {
                sinon.reset();
            });

            it("Responds with a 400 Bad Request error", function() {
                expect(response.body.problem).to.equal("validation-error");
                expect(response.body.title).to.equal("Your request parameters did not validate");
                expect(response.body.invalid_params[0].field).to.equal("signature");
                expect(response.statusCode).to.equal(400);
            });
        });

        context("[400] The timestamp header is missing", function() {
            let response: any;

            before(async function() {
                rateLimitingUtilityStub.resolves();
                serviceStub.resolves();

                response = await appTest
                    .get(`/guests/${guestId}/biometrics-self-enrollment-status`)
                    .set("x-resort-area-code", resortAreaCode)
                    .set("signature", signature)
                    .set("Content-Type", "application/json");
            });

            after(function() {
                sinon.reset();
            });

            it("Responds with a 400 Bad Request error", function() {
                expect(response.body.problem).to.equal("validation-error");
                expect(response.body.title).to.equal("Your request parameters did not validate");
                expect(response.body.invalid_params[0].field).to.equal("timestamp");
                expect(response.statusCode).to.equal(400);
            });
        });

        context("[429] Not enough time has passed since the last request with this guest ID", function() {
            let response: any;

            before(async function() {
                rateLimitingUtilityStub.rejects(new TooManyRequestsHttpBusinessError({}));
                serviceStub.resolves();

                response = await appTest
                    .get(`/guests/${guestId}/biometrics-self-enrollment-status`)
                    .set("x-resort-area-code", resortAreaCode)
                    .set("signature", signature)
                    .set("timestamp", timestamp)
                    .set("Content-Type", "application/json");
            });

            after(function() {
                sinon.reset();
            });

            it("Responds with a 429 Too Many Requests error", function() {
                expect(response.body.problem).to.equal(UdxErrorProblemEnum.TOO_MANY_REQUESTS);
                expect(response.body.title).to.equal("Too Many Requests");
                expect(response.statusCode).to.equal(429);
            });
        });

        context("[422] Signature is invalid", function() {
            let response: any;

            before(async function() {
                rateLimitingUtilityStub.resolves();
                signatureValidationUtilityStub.throws(new InvalidSignatureError());
                serviceStub.resolves();

                response = await appTest
                    .get(`/guests/${guestId}/biometrics-self-enrollment-status`)
                    .set("x-resort-area-code", resortAreaCode)
                    .set("signature", signature)
                    .set("timestamp", timestamp)
                    .set("Content-Type", "application/json");
            });

            after(function() {
                sinon.reset();
            });

            it("Responds with a 422 InvalidSignatureError", function() {
                expect(response.body.problem).to.equal(UdxErrorProblemEnum.INVALID_SIGNATURE);
                expect(response.body.title).to.equal("Signature Mismatch");
                expect(response.statusCode).to.equal(422);
            });
        });

        context("[422] Signature is valid but timestamp is not recent enough", function() {
            let response: any;

            before(async function() {
                signatureValidationUtilityStub.throws(new SignatureExpiredError());
                serviceStub.resolves();

                response = await appTest
                    .get(`/guests/${guestId}/biometrics-self-enrollment-status`)
                    .set("x-resort-area-code", resortAreaCode)
                    .set("signature", signature)
                    .set("timestamp", timestamp)
                    .set("Content-Type", "application/json");
            });

            after(function() {
                sinon.reset();
            });

            it("Responds with a 422 SignatureExpiredError", function() {
                expect(response.body.problem).to.equal(UdxErrorProblemEnum.SIGNATURE_EXPIRED);
                expect(response.body.title).to.equal("Signature Expired");
                expect(response.statusCode).to.equal(422);
            });
        });

        context("[500] Service return value is missing lead TPM's guest ID required to be in the response", function() {
            let response: any;
            let mock: GuestEnrollmentStatusAndEligibilityLogicModel;

            before(async function() {
                rateLimitingUtilityStub.resolves();
                mock = mockGuestEnrollmentStatusAndEligibilityLogicModel();
                delete (mock as Partial<GuestEnrollmentStatusAndEligibilityLogicModel>).guestId;
                serviceStub.resolves(mock);

                response = await appTest
                    .get(`/guests/${guestId}/biometrics-self-enrollment-status`)
                    .set("x-resort-area-code", resortAreaCode)
                    .set("signature", signature)
                    .set("timestamp", timestamp)
                    .set("Content-Type", "application/json");
            });

            after(function() {
                sinon.reset();
            });

            it("Attempts to map service return value to response body", function() {
                expect(mock.guestId).to.be.undefined;
            });

            it("Throws UdxTransformationError", function() {
                expect(createModelSpy.exceptions[0]).to.be.an.instanceOf(UdxTransformationError);
            });

            it("Sets the HTTP response status code to 500", function() {
                expect(response.statusCode).to.equal(500);
            });
        });

        context("[500] Service return value includes a TPM with missing guest ID required to be in the response", function() {
            let response: any;
            let mock: GuestEnrollmentStatusAndEligibilityLogicModel;

            before(async function() {
                rateLimitingUtilityStub.resolves();
                mock = mockGuestEnrollmentStatusAndEligibilityLogicModel();
                delete (mock.travelParty[0] as Partial<GuestEnrollmentStatusAndEligibilityLogicModel>).guestId;
                serviceStub.resolves(mock);

                response = await appTest
                    .get(`/guests/${guestId}/biometrics-self-enrollment-status`)
                    .set("x-resort-area-code", resortAreaCode)
                    .set("signature", signature)
                    .set("timestamp", timestamp)
                    .set("Content-Type", "application/json");
            });

            after(function() {
                sinon.reset();
            });

            it("Attempts to map service return value to response body", function() {
                expect(mock.travelParty[0].guestId).to.be.undefined;
                expect(createModelSpy.exceptions[0]).to.be.an.instanceOf(UdxTransformationError);
            });

            it("Sets the HTTP response status code to 500", function() {
                expect(response.statusCode).to.equal(500);
            });
        });
    });

    describe("[POST] enrollGuest /guests/{guest-id}/biometrics-self-enrollment", function() {
        let rateLimitingUtilityStub: SinonStub;
        let signatureValidationUtilityStub: SinonStub;
        let mockedRequest: GuestBiometricEnrollmentRequestModel;
        let serviceStub: SinonStub;

        before(function() {
            rateLimitingUtilityStub = sinon.stub(RateLimitingUtility, "rateLimitLastRequest");
            signatureValidationUtilityStub = sinon.stub(SignatureValidationUtility, "validateAuthenticityAndAge").returns();
            serviceStub = sinon.stub(SelfEnrollmentService, "submit").resolves();
            sinon.stub(RequestContext, "correlationId").value(correlationId);
            sinon.stub(RequestContext, "resortAreaCode").value("unit test");
        });

        after(function() {
            sinon.restore();
        });

        context("[400] The signature header is missing", function() {
            let response: any;

            before(async function() {
                rateLimitingUtilityStub.resolves();
                serviceStub.resolves();

                response = await appTest
                    .post(`/guests/${guestId}/biometrics-self-enrollment`)
                    .set("x-resort-area-code", resortAreaCode)
                    .set("timestamp", timestamp)
                    .set("Content-Type", "application/json")
                    .send(mockedRequest);
            });

            after(function() {
                sinon.reset();
            });

            it("Responds with a 400 Bad Request error", function() {
                expect(response.body.problem).to.equal("validation-error");
                expect(response.body.title).to.equal("Your request parameters did not validate");
                expect(response.body.invalid_params[0].field).to.equal("signature");
                expect(response.statusCode).to.equal(400);
            });
        });

        context("[400] The timestamp header is missing", function() {
            let response: any;

            before(async function() {
                rateLimitingUtilityStub.resolves();
                serviceStub.resolves();

                response = await appTest
                    .post(`/guests/${guestId}/biometrics-self-enrollment`)
                    .set("x-resort-area-code", resortAreaCode)
                    .set("signature", signature)
                    .set("Content-Type", "application/json")
                    .send(mockedRequest);
            });

            after(function() {
                sinon.reset();
            });

            it("Responds with a 400 Bad Request error", function() {
                expect(response.body.problem).to.equal("validation-error");
                expect(response.body.title).to.equal("Your request parameters did not validate");
                expect(response.body.invalid_params[0].field).to.equal("timestamp");
                expect(response.statusCode).to.equal(400);
            });
        });

        context("[204] Lead TPM is the enrollee", function() {
            let response: any;

            before(async function() {
                mockedRequest = mockGuestBiometricEnrollmentRequestModel();
                rateLimitingUtilityStub.resolves();

                response = await appTest
                    .post(`/guests/${guestId}/biometrics-self-enrollment`)
                    .set("x-resort-area-code", resortAreaCode)
                    .set("signature", signature)
                    .set("timestamp", timestamp)
                    .set("Content-Type", "application/json")
                    .send(mockedRequest);
            });

            after(function() {
                sinon.reset();
            });

            it("Checks last request timestamp for rate limiting", function() {
                expect(rateLimitingUtilityStub.called).to.be.true;
            });

            it("Checks signature for authenticity and age", function() {
                expect(signatureValidationUtilityStub.called).to.be.true;
            });

            it("Calls the service", function() {
                const serviceArgs = serviceStub.args[0];

                expect(serviceArgs[0]).to.equal(guestId);
                expect(serviceArgs[1]).to.equal(resortAreaCode);
                expect(serviceArgs[2]).to.equal(mockedRequest.photo);
                expect(serviceArgs[3]).to.be.undefined;
            });

            it("Sets the HTTP response status code to 204", function() {
                expect(response.statusCode).to.equal(204);
            });
        });

        context("[204] TPM is the enrollee", function() {
            let response: any;

            before(async function() {
                mockedRequest = mockGuestBiometricEnrollmentRequestModel({ member_id: memberId });
                rateLimitingUtilityStub.resolves();

                response = await appTest
                    .post(`/guests/${guestId}/biometrics-self-enrollment`)
                    .set("x-resort-area-code", resortAreaCode)
                    .set("signature", signature)
                    .set("timestamp", timestamp)
                    .set("Content-Type", "application/json")
                    .send(mockedRequest);
            });

            after(function() {
                sinon.reset();
            });

            it("Calls the service", function() {
                const serviceArgs = serviceStub.args[0];

                expect(serviceArgs[0]).to.equal(guestId);
                expect(serviceArgs[1]).to.equal(resortAreaCode);
                expect(serviceArgs[2]).to.equal(mockedRequest.photo);
                expect(serviceArgs[3]).to.equal(mockedRequest.member_id);
            });

            it("Sets the HTTP response status code to 204", function() {
                expect(response.statusCode).to.equal(204);
            });
        });

        context("[400] Lead TPM's photo is missing", function() {
            let response: any;

            before(async function() {
                mockedRequest = mockGuestBiometricEnrollmentRequestModel();
                delete (mockedRequest as Partial<GuestBiometricEnrollmentRequestModel>).photo;
                rateLimitingUtilityStub.resolves();

                response = await appTest
                    .post(`/guests/${guestId}/biometrics-self-enrollment`)
                    .set("x-resort-area-code", resortAreaCode)
                    .set("signature", signature)
                    .set("timestamp", timestamp)
                    .set("Content-Type", "application/json")
                    .send(mockedRequest);
            });

            after(function() {
                sinon.reset();
            });

            it("Identifies the photo field as an invalid parameter in the response body", function() {
                expect(response.body.invalid_params[0].field).to.equal("photo");
            });

            it("Sets the HTTP response status code to 400", function() {
                expect(mockedRequest.photo).to.be.undefined;
                expect(serviceStub.called).to.be.false;
                expect(response.statusCode).to.equal(400);
            });
        });

        context("[404] The given resort area code is not applicable", function() {
            const nonApplicableResortAreaCode = "unit test";
            let response: any;

            before(async function() {
                mockedRequest = mockGuestBiometricEnrollmentRequestModel();
                rateLimitingUtilityStub.resolves();

                response = await appTest
                    .post(`/guests/${guestId}/biometrics-self-enrollment`)
                    .set("x-resort-area-code", nonApplicableResortAreaCode)
                    .set("signature", signature)
                    .set("timestamp", timestamp)
                    .set("Content-Type", "application/json")
                    .send(mockedRequest);
            });

            after(function() {
                sinon.reset();
            });

            it("Indicates the resort area code was not found", function() {
                expect(response.body.title).to.equal("Resort area code not found");
            });

            it("Sets the HTTP response status code to 404", function() {
                expect(serviceStub.called).to.be.false;
                expect(response.statusCode).to.equal(404);
            });
        });

        context("[422] Lead TPM's photo is empty", function() {
            let response: any;

            before(async function() {
                mockedRequest = mockGuestBiometricEnrollmentRequestModel({ photo: "" });
                rateLimitingUtilityStub.resolves();

                response = await appTest
                    .post(`/guests/${guestId}/biometrics-self-enrollment`)
                    .set("x-resort-area-code", resortAreaCode)
                    .set("signature", signature)
                    .set("timestamp", timestamp)
                    .set("Content-Type", "application/json")
                    .send(mockedRequest);
            });

            after(function() {
                sinon.reset();
            });

            it("Identifies the photo field as an invalid parameter", function() {
                expect(response.body.invalid_params[0].field).to.equal("photo");
            });

            it("Sets the HTTP response status code to 422", function() {
                expect(mockedRequest.photo).to.equal("");
                expect(serviceStub.called).to.be.false;
                expect(response.statusCode).to.equal(422);
            });
        });

        context("[429] Not enough time has passed since the last request with this guest ID", function() {
            let response: any;

            before(async function() {
                mockedRequest = mockGuestBiometricEnrollmentRequestModel();
                rateLimitingUtilityStub.rejects(new TooManyRequestsHttpBusinessError({}));

                response = await appTest
                    .post(`/guests/${guestId}/biometrics-self-enrollment`)
                    .set("x-resort-area-code", resortAreaCode)
                    .set("signature", signature)
                    .set("timestamp", timestamp)
                    .set("Content-Type", "application/json")
                    .send(mockedRequest);
            });

            after(function() {
                sinon.reset();
            });

            it("Responds with a 429 Too Many Requests error", function() {
                expect(response.body.problem).to.equal(UdxErrorProblemEnum.TOO_MANY_REQUESTS);
                expect(response.body.title).to.equal("Too Many Requests");
                expect(response.statusCode).to.equal(429);
            });
        });
    });
});
