import { UdxHttpError, WebErrorHandler } from "@udx-node/base-connector";
import { StatusCodesErrorHandler, UdxHttpBusinessError } from "@udx-node/base-server";
import { ErrorHandlerPriorityEnum, ErrorHandlingUtility } from "@udx-node/error-handling";
import { LoggerMockUtility } from "@udx-node/logger";
import { mockGetBiometricsOptOutResponseModel } from "@udx-node/ms-biometrics-connector";
import { mockBase64String } from "@udx-node/nec-digital-platform-connector";
import { RequestContext } from "@udx-node/request-context";
import { FieldsMockUtility } from "@udx-node/testing";
import { expect } from "chai";
import { DateTime } from "luxon";
import sinon, { SinonSpy, SinonStub } from "sinon";
import { BiometricsAmqpAdapter } from "../../../adapters/amqp/biometrics.amqp.adapter";
import { ImageS3Adapter } from "../../../adapters/aws/image.s3.adapter";
import { EnrollmentStatusRedisAdapter } from "../../../adapters/redis/enrollment-status.redis.adapter";
import { BiometricsServiceAdapter } from "../../../adapters/services/biometrics.service.adapter";
import { BiometricsSelfEnrollmentResortAreaCodeEnum } from "../../../enums/biometrics-self-enrollment-resort-area-code.enum";
import { GuestEnrollmentStatusEnum } from "../../../enums/guest-enrollment-status.enum";
import { env } from "../../../env";
import { EnrollmentSubmissionFailureError } from "../../../errors/enrollment-submission-failure.error";
import { IneligibleForEnrollmentError } from "../../../errors/ineligible-for-enrollment.error";
import { TravelPartyMemberNotFoundError } from "../../../errors/travel-party-member-not-found.error";
import { TravelPartyNotFoundError } from "../../../errors/travel-party-not-found.error";
import { GuestEnrollmentStatusRedisModel } from "../../../models/adapters/redis/guest-enrollment-status.redis.model";
import { GuestEnrollmentStatusAndEligibilityLogicModel } from "../../../models/logic/guest-enrollment-status-and-eligibility.logic.model";
import { SelfEnrollmentMessageModel } from "../../../models/messages/self-enrollment.message.model";
import { mockGuestEnrollmentStatusAndEligibilityLogicModel } from "../../../test-utilities/mocks/guest-enrollment-status-and-eligibility-logic.mock";
import { ImageS3KeyUtility } from "../../../utilities/image-s3-key.utility";
import { GetGuestEnrollmentStatusAndEligibilityService } from "../get-guest-enrollment-status-and-eligibility.service";
import { SelfEnrollmentService } from "../self-enrollment.service";

ErrorHandlingUtility.configureUtility(LoggerMockUtility.logger(), {
    [ErrorHandlerPriorityEnum.LOW]: [
        [UdxHttpBusinessError, StatusCodesErrorHandler],
        [UdxHttpError, WebErrorHandler]
    ]
});

const leadTpmGuestId = FieldsMockUtility.guestId();
const memberId = FieldsMockUtility.guestId();
const biometricsProfileId = FieldsMockUtility.correlationId();
const base64HighResPhoto = mockBase64String();
const resortAreaCode = BiometricsSelfEnrollmentResortAreaCodeEnum.UOR;

const now = DateTime.now();
const halfLeadUpTime = env.enrollmentPriorityLeadUpHours / 2;
const halfLeadUpTimeInFuture = now.plus({ hours: halfLeadUpTime }).toISO();
const twiceLeadUpTime = env.enrollmentPriorityLeadUpHours * 2;
const twiceLeadUpTimeInFuture = now.plus({ hours: twiceLeadUpTime }).toISO();
const outsidePriorityLeadUpHours = twiceLeadUpTimeInFuture;
const withinPriorityLeadUpHours = halfLeadUpTimeInFuture;

describe("[Service] SelfEnrollmentService", function() {
    describe("[Method] submit", function() {
        let correlationId: string;
        let deriveForGuestAndTravelPartyStub: SinonStub;
        let getGuestBiometricsOptOutStub: SinonStub;
        let publishToExchangeStub: SinonStub;
        let setByGuestIdStub: SinonStub;
        let logUdxErrorSpy: SinonSpy;

        before(function() {
            correlationId = `[Method] SelfEnrollmentService.submit ${FieldsMockUtility.correlationId()}`;
            sinon.stub(RequestContext, "correlationId").value(correlationId);
            sinon.stub(RequestContext, "resortAreaCode").value(resortAreaCode);
            sinon.stub(ImageS3Adapter, "uploadHighResImage").resolves();
            deriveForGuestAndTravelPartyStub = sinon.stub(GetGuestEnrollmentStatusAndEligibilityService, "deriveForGuestAndTravelParty");
            getGuestBiometricsOptOutStub = sinon.stub(BiometricsServiceAdapter, "getGuestBiometricsOptOut").resolves(null);
            publishToExchangeStub = sinon.stub(BiometricsAmqpAdapter, "publishToExchange");
            setByGuestIdStub = sinon.stub(EnrollmentStatusRedisAdapter, "setByGuestId");
            logUdxErrorSpy = sinon.spy(ErrorHandlingUtility, "logUdxError");
        });

        after(function() {
            sinon.restore();
        });

        context("[Success] Lead TPM is the enrollee and their entitlement's valid-from date-time is outside the priority lead up hours", function() {
            let imageS3Key: string;
            let caughtError: any;

            before(async function() {
                deriveForGuestAndTravelPartyStub.resolves(mockGuestEnrollmentStatusAndEligibilityLogicModel({
                    guestId: leadTpmGuestId,
                    inEnrollmentWindow: true,
                    entitlementValidFromDateTimeIso: outsidePriorityLeadUpHours
                }));
                imageS3Key = ImageS3KeyUtility.deriveImageS3Key(leadTpmGuestId);
                publishToExchangeStub.resolves();
                setByGuestIdStub.resolves();

                try {
                    await SelfEnrollmentService.submit(leadTpmGuestId, resortAreaCode, base64HighResPhoto);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Publishes message to regular queue", function() {
                const message: SelfEnrollmentMessageModel = publishToExchangeStub.args[0][0];

                expect(message.enrolleeGuestId).to.equal(leadTpmGuestId);
                expect(message.imageS3Key).to.equal(imageS3Key);
                expect(publishToExchangeStub.args[0][1]).to.be.false;

                expect(caughtError).to.be.undefined;
            });

            it("Updates the lead TPM's enrollment status to PENDING in the cache", function() {
                const dataToCache: GuestEnrollmentStatusRedisModel = setByGuestIdStub.args[0][1];

                expect(setByGuestIdStub.args[0][0]).to.equal(leadTpmGuestId);
                expect(dataToCache.status).to.equal(GuestEnrollmentStatusEnum.PENDING);
            });
        });

        context("[Success] Lead TPM is the enrollee and their entitlement's valid-from date-time is within the priority lead up hours", function() {
            let imageS3Key: string;
            let caughtError: any;

            before(async function() {
                deriveForGuestAndTravelPartyStub.resolves(mockGuestEnrollmentStatusAndEligibilityLogicModel({
                    guestId: leadTpmGuestId,
                    inEnrollmentWindow: true,
                    entitlementValidFromDateTimeIso: withinPriorityLeadUpHours
                }));
                imageS3Key = ImageS3KeyUtility.deriveImageS3Key(leadTpmGuestId);
                publishToExchangeStub.resolves();
                setByGuestIdStub.resolves();

                try {
                    await SelfEnrollmentService.submit(leadTpmGuestId, resortAreaCode, base64HighResPhoto);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Publishes message to priority queue", function() {
                const message: SelfEnrollmentMessageModel = publishToExchangeStub.args[0][0];

                expect(message.enrolleeGuestId).to.equal(leadTpmGuestId);
                expect(message.imageS3Key).to.equal(imageS3Key);
                expect(publishToExchangeStub.args[0][1]).to.be.true;
                expect(caughtError).to.be.undefined;
            });

            it("Updates the lead TPM's enrollment status to PENDING in the cache", function() {
                const dataToCache: GuestEnrollmentStatusRedisModel = setByGuestIdStub.args[0][1];

                expect(setByGuestIdStub.args[0][0]).to.equal(leadTpmGuestId);
                expect(dataToCache.status).to.equal(GuestEnrollmentStatusEnum.PENDING);
            });
        });

        context("[Success] TPM is the enrollee and their entitlement's valid-from date-time is outside the priority lead up hours", function() {
            let imageS3Key: string;
            let caughtError: any;

            before(async function() {
                publishToExchangeStub.resolves();
                setByGuestIdStub.resolves();

                deriveForGuestAndTravelPartyStub.resolves(mockGuestEnrollmentStatusAndEligibilityLogicModel({
                    inEnrollmentWindow: true,
                    travelParty: [{
                        guestId: memberId,
                        entitlementValidFromDateTimeIso: twiceLeadUpTimeInFuture
                    }, {
                        status: GuestEnrollmentStatusEnum.ENROLLED
                    }]
                }));
                imageS3Key = ImageS3KeyUtility.deriveImageS3Key(memberId);

                try {
                    await SelfEnrollmentService.submit(leadTpmGuestId, resortAreaCode, base64HighResPhoto, memberId);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Publishes message to regular queue", function() {
                const message: SelfEnrollmentMessageModel = publishToExchangeStub.args[0][0];

                expect(message.enrolleeGuestId).to.equal(memberId);
                expect(message.imageS3Key).to.equal(imageS3Key);
                expect(publishToExchangeStub.args[0][1]).to.be.false;
                expect(caughtError).to.be.undefined;
            });

            it("Updates the TPM's enrollment status to PENDING in the cache", function() {
                const dataToCache: GuestEnrollmentStatusRedisModel = setByGuestIdStub.args[0][1];

                expect(setByGuestIdStub.args[0][0]).to.equal(leadTpmGuestId);
                expect(dataToCache.travelParty[0].guestId).to.equal(memberId);
                expect(dataToCache.travelParty[0].status).to.equal(GuestEnrollmentStatusEnum.PENDING);
            });
        });

        context("[Success] TPM is the enrollee and their entitlement's valid-from date-time is within the priority lead up hours", function() {
            let imageS3Key: string;
            let caughtError: any;

            before(async function() {
                publishToExchangeStub.resolves();
                setByGuestIdStub.resolves();

                deriveForGuestAndTravelPartyStub.resolves(mockGuestEnrollmentStatusAndEligibilityLogicModel({
                    inEnrollmentWindow: true,
                    travelParty: [{
                        guestId: memberId,
                        entitlementValidFromDateTimeIso: halfLeadUpTimeInFuture
                    }, {
                        status: GuestEnrollmentStatusEnum.ENROLLED
                    }]
                }));
                imageS3Key = ImageS3KeyUtility.deriveImageS3Key(memberId);

                try {
                    await SelfEnrollmentService.submit(leadTpmGuestId, resortAreaCode, base64HighResPhoto, memberId);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Publishes message to priority queue", function() {
                const message: SelfEnrollmentMessageModel = publishToExchangeStub.args[0][0];

                expect(message.enrolleeGuestId).to.equal(memberId);
                expect(message.imageS3Key).to.equal(imageS3Key);
                expect(publishToExchangeStub.args[0][1]).to.be.true;
                expect(caughtError).to.be.undefined;
            });

            it("Updates the TPM's enrollment status to PENDING in the cache", function() {
                const dataToCache: GuestEnrollmentStatusRedisModel = setByGuestIdStub.args[0][1];

                expect(setByGuestIdStub.args[0][0]).to.equal(leadTpmGuestId);
                expect(dataToCache.travelParty[0].guestId).to.equal(memberId);
                expect(dataToCache.travelParty[0].status).to.equal(GuestEnrollmentStatusEnum.PENDING);
            });
        });

        context("[Failure] Guest has opted out of biometrics", function() {
            let caughtError: any;
            let mockedEnrollmentData: GuestEnrollmentStatusAndEligibilityLogicModel;

            before(async function() {
                mockedEnrollmentData = mockGuestEnrollmentStatusAndEligibilityLogicModel({
                    guestId: leadTpmGuestId,
                    inEnrollmentWindow: true
                });
                deriveForGuestAndTravelPartyStub.resolves(mockedEnrollmentData);
                getGuestBiometricsOptOutStub.resolves(mockGetBiometricsOptOutResponseModel());
                publishToExchangeStub.resolves();
                setByGuestIdStub.resolves();

                try {
                    await SelfEnrollmentService.submit(leadTpmGuestId, resortAreaCode, base64HighResPhoto);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws 422 IneligibleForEnrollmentError: Guest has opted out of biometrics", function() {
                expect(logUdxErrorSpy.args[0][1]).to.equal("Guest has opted out of biometrics");
                expect(logUdxErrorSpy.args[0][3].additionalFields.enrollmentData.guestId).to.equal(leadTpmGuestId);
                expect(caughtError).to.be.an.instanceOf(IneligibleForEnrollmentError);
                expect(publishToExchangeStub.called).to.be.false;
                expect(setByGuestIdStub.called).to.be.false;
            });
        });

        context("[Failure] There is no travel party associated with the lead TPM", function() {
            let caughtError: any;

            before(async function() {
                deriveForGuestAndTravelPartyStub.throws(new TravelPartyNotFoundError(""));
                publishToExchangeStub.resolves();
                setByGuestIdStub.resolves();

                try {
                    await SelfEnrollmentService.submit(leadTpmGuestId, resortAreaCode, base64HighResPhoto);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws 404 TravelPartyNotFoundError", function() {
                expect(caughtError).to.be.an.instanceOf(TravelPartyNotFoundError);
                expect(publishToExchangeStub.called).to.be.false;
                expect(setByGuestIdStub.called).to.be.false;
            });
        });

        context("[Failure] TPM enrollee is not found", function() {
            let caughtError: any;
            let mockedEnrollmentData: GuestEnrollmentStatusAndEligibilityLogicModel;

            before(async function() {
                mockedEnrollmentData = mockGuestEnrollmentStatusAndEligibilityLogicModel({
                    inEnrollmentWindow: true,
                    travelParty: [{ inEnrollmentWindow: true }]
                });
                deriveForGuestAndTravelPartyStub.resolves(mockedEnrollmentData);
                publishToExchangeStub.resolves();
                setByGuestIdStub.resolves();

                try {
                    await SelfEnrollmentService.submit(leadTpmGuestId, resortAreaCode, base64HighResPhoto, memberId);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws 404 TravelPartyMemberNotFoundError", function() {
                expect(mockedEnrollmentData.travelParty.length).to.equal(1);
                expect(mockedEnrollmentData.travelParty[0].guestId).to.not.equal(memberId);
                expect(caughtError).to.be.an.instanceOf(TravelPartyMemberNotFoundError);
                expect(publishToExchangeStub.called).to.be.false;
                expect(setByGuestIdStub.called).to.be.false;
            });
        });

        context("[Failure] Lead-TPM enrollee is not in the enrollment window", function() {
            let caughtError: any;
            let mockedEnrollmentData: GuestEnrollmentStatusAndEligibilityLogicModel;

            before(async function() {
                mockedEnrollmentData = mockGuestEnrollmentStatusAndEligibilityLogicModel({
                    guestId: leadTpmGuestId,
                    travelParty: [{
                        guestId: memberId,
                        inEnrollmentWindow: true
                    }]
                });
                deriveForGuestAndTravelPartyStub.resolves(mockedEnrollmentData);
                publishToExchangeStub.resolves();
                setByGuestIdStub.resolves();

                try {
                    await SelfEnrollmentService.submit(leadTpmGuestId, resortAreaCode, base64HighResPhoto);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws 422 IneligibleForEnrollmentError: Not in self-enrollment window", function() {
                expect(mockedEnrollmentData.inEnrollmentWindow).to.be.false;
                expect(mockedEnrollmentData.status).to.equal(GuestEnrollmentStatusEnum.UNENROLLED);
                expect(mockedEnrollmentData.biometricsProfileId).to.be.undefined;
                expect(logUdxErrorSpy.args[0][1]).to.equal("Not in self-enrollment window");
                expect(logUdxErrorSpy.args[0][3].additionalFields.enrollmentData.guestId).to.equal(leadTpmGuestId);
                expect(caughtError).to.be.an.instanceOf(IneligibleForEnrollmentError);
                expect(publishToExchangeStub.called).to.be.false;
                expect(setByGuestIdStub.called).to.be.false;
            });
        });

        context("[Failure] Lead-TPM enrollee's derived enrollment status is PENDING", function() {
            let caughtError: any;
            let mockedEnrollmentData: GuestEnrollmentStatusAndEligibilityLogicModel;

            before(async function() {
                mockedEnrollmentData = mockGuestEnrollmentStatusAndEligibilityLogicModel({
                    guestId: leadTpmGuestId,
                    inEnrollmentWindow: true,
                    status: GuestEnrollmentStatusEnum.PENDING,
                    biometricsProfileId,
                    travelParty: [{
                        guestId: memberId,
                        inEnrollmentWindow: true
                    }]
                });
                deriveForGuestAndTravelPartyStub.resolves(mockedEnrollmentData);
                publishToExchangeStub.resolves();
                setByGuestIdStub.resolves();

                try {
                    await SelfEnrollmentService.submit(leadTpmGuestId, resortAreaCode, base64HighResPhoto);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws 422 IneligibleForEnrollmentError: Previous self-enrollment pending", function() {
                expect(mockedEnrollmentData.inEnrollmentWindow).to.be.true;
                expect(mockedEnrollmentData.status).to.equal(GuestEnrollmentStatusEnum.PENDING);
                expect(mockedEnrollmentData.biometricsProfileId).to.equal(biometricsProfileId);
                expect(logUdxErrorSpy.args[0][1]).to.equal("Previous self-enrollment pending");
                expect(logUdxErrorSpy.args[0][3].additionalFields.enrollmentData.guestId).to.equal(leadTpmGuestId);
                expect(caughtError).to.be.an.instanceOf(IneligibleForEnrollmentError);
                expect(publishToExchangeStub.called).to.be.false;
                expect(setByGuestIdStub.called).to.be.false;
            });
        });

        context("[Failure] Lead-TPM enrollee's derived enrollment status is ENROLLED", function() {
            let caughtError: any;
            let mockedEnrollmentData: GuestEnrollmentStatusAndEligibilityLogicModel;

            before(async function() {
                mockedEnrollmentData = mockGuestEnrollmentStatusAndEligibilityLogicModel({
                    guestId: leadTpmGuestId,
                    inEnrollmentWindow: true,
                    status: GuestEnrollmentStatusEnum.ENROLLED,
                    biometricsProfileId,
                    travelParty: [{
                        guestId: memberId,
                        inEnrollmentWindow: true
                    }]
                });
                deriveForGuestAndTravelPartyStub.resolves(mockedEnrollmentData);
                publishToExchangeStub.resolves();
                setByGuestIdStub.resolves();

                try {
                    await SelfEnrollmentService.submit(leadTpmGuestId, resortAreaCode, base64HighResPhoto);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws 422 IneligibleForEnrollmentError: Already enrolled", function() {
                expect(mockedEnrollmentData.inEnrollmentWindow).to.be.true;
                expect(mockedEnrollmentData.status).to.equal(GuestEnrollmentStatusEnum.ENROLLED);
                expect(mockedEnrollmentData.biometricsProfileId).to.equal(biometricsProfileId);
                expect(logUdxErrorSpy.args[0][1]).to.equal("Already enrolled");
                expect(logUdxErrorSpy.args[0][3].additionalFields.enrollmentData.guestId).to.equal(leadTpmGuestId);
                expect(caughtError).to.be.an.instanceOf(IneligibleForEnrollmentError);
                expect(publishToExchangeStub.called).to.be.false;
                expect(setByGuestIdStub.called).to.be.false;
            });
        });

        context("[Failure] Lead-TPM enrollee's derived enrollment status is unrecognized", function() {
            let caughtError: any;
            let mockedEnrollmentData: GuestEnrollmentStatusAndEligibilityLogicModel;

            before(async function() {
                mockedEnrollmentData = mockGuestEnrollmentStatusAndEligibilityLogicModel({
                    guestId: leadTpmGuestId,
                    inEnrollmentWindow: true,
                    status: "IMPOSSIBLE" as GuestEnrollmentStatusEnum,
                    biometricsProfileId,
                    travelParty: [{
                        guestId: memberId,
                        inEnrollmentWindow: true
                    }]
                });
                deriveForGuestAndTravelPartyStub.resolves(mockedEnrollmentData);
                publishToExchangeStub.resolves();
                setByGuestIdStub.resolves();

                try {
                    await SelfEnrollmentService.submit(leadTpmGuestId, resortAreaCode, base64HighResPhoto);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws 422 IneligibleForEnrollmentError: Unable to validate eligibility due to unrecognized self-enrollment status", function() {
                expect(mockedEnrollmentData.inEnrollmentWindow).to.be.true;
                expect(mockedEnrollmentData.status).to.not.be.oneOf(Object.keys(GuestEnrollmentStatusEnum));
                expect(mockedEnrollmentData.biometricsProfileId).to.equal(biometricsProfileId);
                expect(logUdxErrorSpy.args[0][1]).to.equal("Unable to validate eligibility due to unrecognized self-enrollment status");
                expect(logUdxErrorSpy.args[0][3].additionalFields.enrollmentData.guestId).to.equal(leadTpmGuestId);
                expect(caughtError).to.be.an.instanceOf(IneligibleForEnrollmentError);
                expect(publishToExchangeStub.called).to.be.false;
                expect(setByGuestIdStub.called).to.be.false;
            });
        });

        context("[Failure] Lead-TPM enrollee's derived enrollment status is UNENROLLED but the guest has a biometric profile ID", function() {
            let caughtError: any;
            let mockedEnrollmentData: GuestEnrollmentStatusAndEligibilityLogicModel;

            before(async function() {
                mockedEnrollmentData = mockGuestEnrollmentStatusAndEligibilityLogicModel({
                    guestId: leadTpmGuestId,
                    inEnrollmentWindow: true,
                    biometricsProfileId,
                    travelParty: [{
                        guestId: memberId,
                        inEnrollmentWindow: true
                    }]
                });
                deriveForGuestAndTravelPartyStub.resolves(mockedEnrollmentData);
                publishToExchangeStub.resolves();
                setByGuestIdStub.resolves();

                try {
                    await SelfEnrollmentService.submit(leadTpmGuestId, resortAreaCode, base64HighResPhoto);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws 422 IneligibleForEnrollmentError: Already enrolled despite stale self-enrollment status", function() {
                expect(mockedEnrollmentData.inEnrollmentWindow).to.be.true;
                expect(mockedEnrollmentData.status).to.equal(GuestEnrollmentStatusEnum.UNENROLLED);
                expect(mockedEnrollmentData.biometricsProfileId).to.equal(biometricsProfileId);
                expect(logUdxErrorSpy.args[0][1]).to.equal("Already enrolled despite stale self-enrollment status");
                expect(logUdxErrorSpy.args[0][3].additionalFields.enrollmentData.guestId).to.equal(leadTpmGuestId);
                expect(caughtError).to.be.an.instanceOf(IneligibleForEnrollmentError);
                expect(publishToExchangeStub.called).to.be.false;
                expect(setByGuestIdStub.called).to.be.false;
            });
        });

        context("[Failure] TPM enrollee is not in the enrollment window", function() {
            let caughtError: any;
            let mockedEnrollmentData: GuestEnrollmentStatusAndEligibilityLogicModel;

            before(async function() {
                mockedEnrollmentData = mockGuestEnrollmentStatusAndEligibilityLogicModel({
                    guestId: leadTpmGuestId,
                    inEnrollmentWindow: true,
                    travelParty: [{
                        guestId: memberId,
                        inEnrollmentWindow: false
                    }]
                });
                deriveForGuestAndTravelPartyStub.resolves(mockedEnrollmentData);
                publishToExchangeStub.resolves();
                setByGuestIdStub.resolves();

                try {
                    await SelfEnrollmentService.submit(leadTpmGuestId, resortAreaCode, base64HighResPhoto, memberId);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws 422 IneligibleForEnrollmentError: Not in self-enrollment window", function() {
                expect(mockedEnrollmentData.inEnrollmentWindow).to.be.true;
                expect(mockedEnrollmentData.status).to.equal(GuestEnrollmentStatusEnum.UNENROLLED);
                expect(mockedEnrollmentData.biometricsProfileId).to.be.undefined;
                expect(mockedEnrollmentData.travelParty[0].inEnrollmentWindow).to.be.false;
                expect(mockedEnrollmentData.travelParty[0].status).to.equal(GuestEnrollmentStatusEnum.UNENROLLED);
                expect(mockedEnrollmentData.travelParty[0].biometricsProfileId).to.be.undefined;
                expect(logUdxErrorSpy.args[0][1]).to.equal("Not in self-enrollment window");
                expect(logUdxErrorSpy.args[0][3].additionalFields.enrollmentData.guestId).to.equal(memberId);
                expect(caughtError).to.be.an.instanceOf(IneligibleForEnrollmentError);
                expect(publishToExchangeStub.called).to.be.false;
                expect(setByGuestIdStub.called).to.be.false;
            });
        });

        context("[Failure] TPM enrollee's derived enrollment status is PENDING", function() {
            let caughtError: any;
            let mockedEnrollmentData: GuestEnrollmentStatusAndEligibilityLogicModel;

            before(async function() {
                mockedEnrollmentData = mockGuestEnrollmentStatusAndEligibilityLogicModel({
                    guestId: leadTpmGuestId,
                    inEnrollmentWindow: true,
                    travelParty: [{
                        guestId: memberId,
                        inEnrollmentWindow: true,
                        status: GuestEnrollmentStatusEnum.PENDING,
                        biometricsProfileId
                    }]
                });
                deriveForGuestAndTravelPartyStub.resolves(mockedEnrollmentData);
                publishToExchangeStub.resolves();
                setByGuestIdStub.resolves();

                try {
                    await SelfEnrollmentService.submit(leadTpmGuestId, resortAreaCode, base64HighResPhoto, memberId);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws 422 IneligibleForEnrollmentError: Previous self-enrollment pending", function() {
                expect(mockedEnrollmentData.inEnrollmentWindow).to.be.true;
                expect(mockedEnrollmentData.status).to.equal(GuestEnrollmentStatusEnum.UNENROLLED);
                expect(mockedEnrollmentData.biometricsProfileId).to.be.undefined;
                expect(mockedEnrollmentData.travelParty[0].inEnrollmentWindow).to.be.true;
                expect(mockedEnrollmentData.travelParty[0].status).to.equal(GuestEnrollmentStatusEnum.PENDING);
                expect(mockedEnrollmentData.travelParty[0].biometricsProfileId).to.equal(biometricsProfileId);
                expect(logUdxErrorSpy.args[0][1]).to.equal("Previous self-enrollment pending");
                expect(logUdxErrorSpy.args[0][3].additionalFields.enrollmentData.guestId).to.equal(memberId);
                expect(caughtError).to.be.an.instanceOf(IneligibleForEnrollmentError);
                expect(publishToExchangeStub.called).to.be.false;
                expect(setByGuestIdStub.called).to.be.false;
            });
        });

        context("[Failure] TPM enrollee's derived enrollment status is ENROLLED", function() {
            let caughtError: any;
            let mockedEnrollmentData: GuestEnrollmentStatusAndEligibilityLogicModel;

            before(async function() {
                mockedEnrollmentData = mockGuestEnrollmentStatusAndEligibilityLogicModel({
                    guestId: leadTpmGuestId,
                    inEnrollmentWindow: true,
                    travelParty: [{
                        guestId: memberId,
                        inEnrollmentWindow: true,
                        status: GuestEnrollmentStatusEnum.ENROLLED,
                        biometricsProfileId
                    }]
                });
                deriveForGuestAndTravelPartyStub.resolves(mockedEnrollmentData);
                publishToExchangeStub.resolves();
                setByGuestIdStub.resolves();

                try {
                    await SelfEnrollmentService.submit(leadTpmGuestId, resortAreaCode, base64HighResPhoto, memberId);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws 422 IneligibleForEnrollmentError: Already enrolled", function() {
                expect(mockedEnrollmentData.inEnrollmentWindow).to.be.true;
                expect(mockedEnrollmentData.status).to.equal(GuestEnrollmentStatusEnum.UNENROLLED);
                expect(mockedEnrollmentData.biometricsProfileId).to.be.undefined;
                expect(mockedEnrollmentData.travelParty[0].inEnrollmentWindow).to.be.true;
                expect(mockedEnrollmentData.travelParty[0].status).to.equal(GuestEnrollmentStatusEnum.ENROLLED);
                expect(mockedEnrollmentData.travelParty[0].biometricsProfileId).to.equal(biometricsProfileId);
                expect(logUdxErrorSpy.args[0][1]).to.equal("Already enrolled");
                expect(logUdxErrorSpy.args[0][3].additionalFields.enrollmentData.guestId).to.equal(memberId);
                expect(caughtError).to.be.an.instanceOf(IneligibleForEnrollmentError);
                expect(publishToExchangeStub.called).to.be.false;
                expect(setByGuestIdStub.called).to.be.false;
            });
        });

        context("[Failure] TPM enrollee's derived enrollment status is UNENROLLED but the guest has a biometric profile ID", function() {
            let caughtError: any;
            let mockedEnrollmentData: GuestEnrollmentStatusAndEligibilityLogicModel;

            before(async function() {
                mockedEnrollmentData = mockGuestEnrollmentStatusAndEligibilityLogicModel({
                    guestId: leadTpmGuestId,
                    inEnrollmentWindow: true,
                    travelParty: [{
                        guestId: memberId,
                        inEnrollmentWindow: true,
                        biometricsProfileId
                    }]
                });
                deriveForGuestAndTravelPartyStub.resolves(mockedEnrollmentData);
                publishToExchangeStub.resolves();
                setByGuestIdStub.resolves();

                try {
                    await SelfEnrollmentService.submit(leadTpmGuestId, resortAreaCode, base64HighResPhoto, memberId);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws 422 IneligibleForEnrollmentError: Already enrolled despite stale self-enrollment status", function() {
                expect(mockedEnrollmentData.inEnrollmentWindow).to.be.true;
                expect(mockedEnrollmentData.status).to.equal(GuestEnrollmentStatusEnum.UNENROLLED);
                expect(mockedEnrollmentData.biometricsProfileId).to.be.undefined;
                expect(mockedEnrollmentData.travelParty[0].inEnrollmentWindow).to.be.true;
                expect(mockedEnrollmentData.travelParty[0].status).to.equal(GuestEnrollmentStatusEnum.UNENROLLED);
                expect(mockedEnrollmentData.travelParty[0].biometricsProfileId).to.equal(biometricsProfileId);
                expect(logUdxErrorSpy.args[0][1]).to.equal("Already enrolled despite stale self-enrollment status");
                expect(logUdxErrorSpy.args[0][3].additionalFields.enrollmentData.guestId).to.equal(memberId);
                expect(caughtError).to.be.an.instanceOf(IneligibleForEnrollmentError);
                expect(publishToExchangeStub.called).to.be.false;
                expect(setByGuestIdStub.called).to.be.false;
            });
        });

        context("[Failure] There is an error publishing the self-enrollment message", function() {
            let caughtError: any;
            let mockedEnrollmentData: GuestEnrollmentStatusAndEligibilityLogicModel;

            before(async function() {
                mockedEnrollmentData = mockGuestEnrollmentStatusAndEligibilityLogicModel({
                    guestId: leadTpmGuestId,
                    inEnrollmentWindow: true
                });
                deriveForGuestAndTravelPartyStub.resolves(mockedEnrollmentData);
                publishToExchangeStub.rejects();
                setByGuestIdStub.resolves();

                try {
                    await SelfEnrollmentService.submit(leadTpmGuestId, resortAreaCode, base64HighResPhoto);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws 500 EnrollmentSubmissionFailureError", function() {
                expect(mockedEnrollmentData.inEnrollmentWindow).to.be.true;
                expect(mockedEnrollmentData.status).to.equal(GuestEnrollmentStatusEnum.UNENROLLED);
                expect(mockedEnrollmentData.biometricsProfileId).to.be.undefined;
                expect(caughtError).to.be.an.instanceOf(EnrollmentSubmissionFailureError);
                expect(publishToExchangeStub.called).to.be.true;
                expect(setByGuestIdStub.called).to.be.false;
            });
        });

        context("[Success] There is an error caching the guest's enrollment status", function() {
            let caughtError: any;
            let mockedEnrollmentData: GuestEnrollmentStatusAndEligibilityLogicModel;

            before(async function() {
                mockedEnrollmentData = mockGuestEnrollmentStatusAndEligibilityLogicModel({
                    guestId: leadTpmGuestId,
                    inEnrollmentWindow: true
                });
                deriveForGuestAndTravelPartyStub.resolves(mockedEnrollmentData);
                publishToExchangeStub.resolves();
                setByGuestIdStub.rejects();

                try {
                    await SelfEnrollmentService.submit(leadTpmGuestId, resortAreaCode, base64HighResPhoto);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Ignores the error thrown by the Redis adapter", function() {
                expect(mockedEnrollmentData.inEnrollmentWindow).to.be.true;
                expect(mockedEnrollmentData.status).to.equal(GuestEnrollmentStatusEnum.PENDING);
                expect(mockedEnrollmentData.biometricsProfileId).to.be.undefined;
                expect(caughtError).to.be.undefined;
                expect(publishToExchangeStub.called).to.be.true;
                expect(setByGuestIdStub.called).to.be.true;
            });
        });
    });
});
