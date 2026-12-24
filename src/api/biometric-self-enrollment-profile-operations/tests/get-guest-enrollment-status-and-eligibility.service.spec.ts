import { ConnectorMockUtility, NotFoundHttpError, UdxHttpError, WebErrorHandler } from "@udx-node/base-connector";
import { UnknownHttpBusinessError } from "@udx-node/base-server";
import { ErrorHandlerPriorityEnum, ErrorHandlingUtility } from "@udx-node/error-handling";
import { LoggerMockUtility } from "@udx-node/logger";
import {
    mockGetBiometricProfileResponseModel
} from "@udx-node/ms-biometrics-connector";
import {
    GetEntitlementResponseModel,
    MockEntitlementValidityResponseModelParams,
    mockGetEntitlementResponseModel
} from "@udx-node/ms-resort-tickets-connector";
import { TravelPartyMemberResponseModel, TravelPartyMembersConnector, TravelPartyMembersCrudMockUtility } from "@udx-node/ms-travel-party-members-connector";
import { ConnectionTimeoutRedisError, NotFoundRedisError } from "@udx-node/redis-connector";
import { FieldsMockUtility } from "@udx-node/testing";
import { expect } from "chai";
import { DateTime } from "luxon";
import sinon, { SinonSpy, SinonStub } from "sinon";
import { EnrollmentStatusRedisAdapter } from "../../../adapters/redis/enrollment-status.redis.adapter";
import { BiometricsServiceAdapter } from "../../../adapters/services/biometrics.service.adapter";
import { ResortTicketsServiceAdapter } from "../../../adapters/services/resort-tickets.service.adapter";
import { TravelPartyMembersServiceAdapter } from "../../../adapters/services/travel-party-members.service.adapter";
import { BiometricsSelfEnrollmentResortAreaCodeEnum } from "../../../enums/biometrics-self-enrollment-resort-area-code.enum";
import { GuestEnrollmentStatusEnum } from "../../../enums/guest-enrollment-status.enum";
import { env } from "../../../env";
import { TravelPartyNotFoundError } from "../../../errors/travel-party-not-found.error";
import { GuestEnrollmentStatusRedisModel } from "../../../models/adapters/redis/guest-enrollment-status.redis.model";
import { EnrollmentStatusAndEligibilityLogicModel } from "../../../models/logic/enrollment-status-and-eligibility.logic.model";
import { GuestEnrollmentStatusAndEligibilityLogicModel } from "../../../models/logic/guest-enrollment-status-and-eligibility.logic.model";
import { mockGuestEnrollmentStatusRedisModel } from "../../../test-utilities/mocks/enrollment-status-redis.mock";
import { mockEnrollmentStatusAndEligibilityLogicModel } from "../../../test-utilities/mocks/guest-enrollment-status-and-eligibility-logic.mock";
import { GetGuestEnrollmentStatusAndEligibilityService } from "../get-guest-enrollment-status-and-eligibility.service";

const leadTpmId = FieldsMockUtility.guestId();
const resortAreaCode = BiometricsSelfEnrollmentResortAreaCodeEnum.UOR;
const halfLeadUpTime = env.enrollmentWindowLeadUpHours / 2;
const now = DateTime.now();
const halfLeadUpTimeInFuture = now.plus({ hours: halfLeadUpTime }).toISO();
const halfLeadUpTimeInPast = now.minus({ hours: halfLeadUpTime }).toISO();
const twiceLeadUpTime = env.enrollmentWindowLeadUpHours * 2;
const twiceLeadUpTimeInFuture = now.plus({ hours: twiceLeadUpTime }).toISO();
const twiceLeadUpTimeInPast = now.minus({ hours: twiceLeadUpTime }).toISO();
// too early to enroll for this entitlement
const upcomingEntitlementValidity = {
    valid_from_datetime: twiceLeadUpTimeInFuture,
    valid_through_datetime: twiceLeadUpTimeInFuture
};
// qualified to enroll in enrollment window
const inEnrollmentWindowEntitlementValidity = {
    valid_from_datetime: halfLeadUpTimeInPast,
    valid_through_datetime: halfLeadUpTimeInFuture
};
// qualified to enroll in longest enrollment window
const inLongestEnrollmentWindowEntitlementValidity = {
    valid_from_datetime: halfLeadUpTimeInPast,
    valid_through_datetime: twiceLeadUpTimeInFuture
};
// qualified to enroll in enrollment window lead up time to entitlement valid-from date-time
const withinLeadUpTimeEntitlementValidity = {
    valid_from_datetime: halfLeadUpTimeInFuture,
    valid_through_datetime: twiceLeadUpTimeInFuture
};
// too late to enroll for this entitlement
const expiredEntitlementValidity = {
    valid_from_datetime: twiceLeadUpTimeInPast,
    valid_through_datetime: halfLeadUpTimeInPast
};

ErrorHandlingUtility.configureUtility(LoggerMockUtility.logger(), {
    [ErrorHandlerPriorityEnum.LOW]: [
        [UdxHttpError, WebErrorHandler]
    ]
});

describe("[Service] GetGuestEnrollmentStatusAndEligibilityService", function() {
    /**
     * The permutations of eligibility conditions should be ordered as follows:
     * 1. Lead travel party member (TPM) in enrollment window (has eligible entitlement)?
     * 1.1 Has non-expired entitlement?
     * 1.2 Current time is within entitlement lead-up time or before entitlement valid-through date-time?
     * 2. Has travel party?
     * 3. Has biometric profile?
     * 4. Cached?
     */
    describe("[Method] deriveForGuestAndTravelParty", function() {
        let travelPartyMembersServiceAdapterStub: SinonStub;
        let resortTicketsServiceAdapterStub: SinonStub;
        let biometricsServiceAdapterStub: SinonStub;
        let statusCacheDeleteByGuestIdStub: SinonStub;
        let statusCacheGetByGuestIdStub: SinonStub;
        let statusCacheSetByGuestIdStub: SinonStub;
        let deriveStatusAndEligibilityStub: SinonStub;
        let statusGetIndividualStub: SinonStub;

        before(function() {
            travelPartyMembersServiceAdapterStub = sinon.stub(TravelPartyMembersServiceAdapter, "getTravelPartyByGuestId");
            resortTicketsServiceAdapterStub = sinon.stub(ResortTicketsServiceAdapter, "searchTickets");
            biometricsServiceAdapterStub = sinon.stub(BiometricsServiceAdapter, "getBiometricProfileByGuestId");
            statusCacheDeleteByGuestIdStub = sinon.stub(EnrollmentStatusRedisAdapter, "deleteByGuestId");
            statusCacheGetByGuestIdStub = sinon.stub(EnrollmentStatusRedisAdapter, "getByGuestId");
            statusCacheSetByGuestIdStub = sinon.stub(EnrollmentStatusRedisAdapter, "setByGuestId");
            statusGetIndividualStub = sinon.stub(EnrollmentStatusRedisAdapter, "getIndividualStatus");
        });

        after(function() {
            sinon.restore();
        });

        context("[Success] Lead TPM does not have entitlements", function() {
            let mockTravelPartyMembers: TravelPartyMemberResponseModel[];
            let statusDocument: GuestEnrollmentStatusAndEligibilityLogicModel;

            before(async function() {
                mockTravelPartyMembers = [
                    TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel({ member_id: leadTpmId }),
                    TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel()
                ];
                travelPartyMembersServiceAdapterStub.resolves(mockTravelPartyMembers);
                biometricsServiceAdapterStub.rejects(new NotFoundHttpError("Stubbed adapter method rejection"));
                resortTicketsServiceAdapterStub.resolves([]);
                statusCacheDeleteByGuestIdStub.resolves();

                statusDocument = await GetGuestEnrollmentStatusAndEligibilityService.deriveForGuestAndTravelParty(leadTpmId, resortAreaCode);
            });

            after(function() {
                sinon.reset();
            });

            it("Skips getting travel party data", function() {
                expect(mockTravelPartyMembers.length).to.be.greaterThan(1);
                expect(travelPartyMembersServiceAdapterStub.called).to.be.false;
                expect(statusDocument.travelParty.length).to.equal(0);
            });

            it("Indicates the lead TPM is not in the enrollment window", function() {
                expect(statusDocument.inEnrollmentWindow).to.be.false;
            });

            it("Excludes fields that rely on entitlement data", function() {
                expect(statusDocument.enrollmentWindowEndDateTimeIso).to.be.undefined;
                expect(statusDocument.enrollmentWindowStartDateTimeIso).to.be.undefined;
                expect(statusDocument.entitlementValidFromDateTimeIso).to.be.undefined;
                expect(statusDocument.firstName).to.be.undefined;
                expect(statusDocument.lastName).to.be.undefined;
            });

            it("Deletes any existing enrollment status from the cache", function() {
                expect(statusCacheDeleteByGuestIdStub.args[0][0]).to.equal(leadTpmId);
            });

            it("Returns only lead TPM's status", function() {
                expect(statusDocument).to.be.an.instanceOf(GuestEnrollmentStatusAndEligibilityLogicModel);
                expect(statusDocument.guestId).to.equal(leadTpmId);
                expect(statusDocument.status).to.equal(GuestEnrollmentStatusEnum.UNENROLLED);
                expect(statusDocument.biometricsProfileId).to.be.undefined;
            });
        });

        context("[Success] Lead TPM's entitlements have expired", function() {
            let mockTravelPartyMembers: TravelPartyMemberResponseModel[];
            let statusDocument: GuestEnrollmentStatusAndEligibilityLogicModel;

            before(async function() {
                mockTravelPartyMembers = [
                    TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel({ member_id: leadTpmId }),
                    TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel()
                ];
                travelPartyMembersServiceAdapterStub.resolves(mockTravelPartyMembers);
                biometricsServiceAdapterStub.rejects(new NotFoundHttpError("Stubbed adapter method rejection"));
                resortTicketsServiceAdapterStub.onCall(0).resolves([
                    mockGetEntitlementResponseModel({ validity: expiredEntitlementValidity }),
                    mockGetEntitlementResponseModel({ validity: expiredEntitlementValidity })
                ]);
                resortTicketsServiceAdapterStub.onCall(1).resolves([
                    mockGetEntitlementResponseModel({ validity: withinLeadUpTimeEntitlementValidity })
                ]);
                statusCacheDeleteByGuestIdStub.resolves();

                statusDocument = await GetGuestEnrollmentStatusAndEligibilityService.deriveForGuestAndTravelParty(leadTpmId, resortAreaCode);
            });

            after(function() {
                sinon.reset();
            });

            it("Skips getting travel party data", function() {
                expect(mockTravelPartyMembers.length).to.be.greaterThan(1);
                expect(resortTicketsServiceAdapterStub.callCount).to.equal(1);
                expect(travelPartyMembersServiceAdapterStub.called).to.be.false;
                expect(statusDocument.travelParty.length).to.equal(0);
            });

            it("Indicates the lead TPM is not in the enrollment window", function() {
                expect(statusDocument.inEnrollmentWindow).to.be.false;
            });

            it("Excludes fields that rely on entitlement data", function() {
                expect(statusDocument.enrollmentWindowEndDateTimeIso).to.be.undefined;
                expect(statusDocument.enrollmentWindowStartDateTimeIso).to.be.undefined;
                expect(statusDocument.entitlementValidFromDateTimeIso).to.be.undefined;
                expect(statusDocument.firstName).to.be.undefined;
                expect(statusDocument.lastName).to.be.undefined;
            });

            it("Deletes any existing enrollment status from the cache", function() {
                expect(statusCacheDeleteByGuestIdStub.args[0][0]).to.equal(leadTpmId);
            });

            it("Returns only lead TPM's status", function() {
                expect(statusDocument).to.be.an.instanceOf(GuestEnrollmentStatusAndEligibilityLogicModel);
                expect(statusDocument.guestId).to.equal(leadTpmId);
                expect(statusDocument.status).to.equal(GuestEnrollmentStatusEnum.UNENROLLED);
                expect(statusDocument.biometricsProfileId).to.be.undefined;
            });
        });

        context("[Success] Lead TPM has no valid entitlement due to unusable entitlement validity date-times", function() {
            let mockTravelPartyMembers: TravelPartyMemberResponseModel[];
            let unusableEntitlementValidity: MockEntitlementValidityResponseModelParams;
            let statusDocument: GuestEnrollmentStatusAndEligibilityLogicModel;

            before(async function() {
                mockTravelPartyMembers = [
                    TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel({ member_id: leadTpmId }),
                    TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel()
                ];
                travelPartyMembersServiceAdapterStub.resolves(mockTravelPartyMembers);
                biometricsServiceAdapterStub.rejects(new NotFoundHttpError("Stubbed adapter method rejection"));
                unusableEntitlementValidity = {
                    valid_from_datetime: "",
                    valid_through_datetime: undefined
                };
                resortTicketsServiceAdapterStub.onCall(0).resolves([
                    mockGetEntitlementResponseModel({ validity: unusableEntitlementValidity })
                ]);
                resortTicketsServiceAdapterStub.onCall(1).resolves([
                    mockGetEntitlementResponseModel({ validity: unusableEntitlementValidity })
                ]);
                statusCacheDeleteByGuestIdStub.resolves();

                statusDocument = await GetGuestEnrollmentStatusAndEligibilityService.deriveForGuestAndTravelParty(leadTpmId, resortAreaCode);
            });

            after(function() {
                sinon.reset();
            });

            it("Skips getting travel party data", function() {
                expect(mockTravelPartyMembers.length).to.be.greaterThan(1);
                expect(resortTicketsServiceAdapterStub.callCount).to.equal(1);
                expect(travelPartyMembersServiceAdapterStub.called).to.be.false;
                expect(statusDocument.travelParty.length).to.equal(0);
            });

            it("Indicates the lead TPM is not in the enrollment window", function() {
                expect(statusDocument.inEnrollmentWindow).to.be.false;
            });

            it("Excludes fields that rely on entitlement data", function() {
                expect(statusDocument.enrollmentWindowEndDateTimeIso).to.be.undefined;
                expect(statusDocument.enrollmentWindowStartDateTimeIso).to.be.undefined;
                expect(statusDocument.entitlementValidFromDateTimeIso).to.be.undefined;
                expect(statusDocument.firstName).to.be.undefined;
                expect(statusDocument.lastName).to.be.undefined;
            });

            it("Deletes any existing enrollment status from the cache", function() {
                expect(statusCacheDeleteByGuestIdStub.args[0][0]).to.equal(leadTpmId);
            });

            it("Returns only lead TPM's status", function() {
                expect(statusDocument).to.be.an.instanceOf(GuestEnrollmentStatusAndEligibilityLogicModel);
                expect(statusDocument.guestId).to.equal(leadTpmId);
                expect(statusDocument.status).to.equal(GuestEnrollmentStatusEnum.UNENROLLED);
                expect(statusDocument.biometricsProfileId).to.be.undefined;
            });
        });

        context("[Success] Lead TPM has an upcoming entitlement preceded by one with an invalid from date", function() {
            let statusDocument: GuestEnrollmentStatusAndEligibilityLogicModel;
            let upcomingEntitlement: GetEntitlementResponseModel;

            before(async function() {
                biometricsServiceAdapterStub.rejects(new NotFoundHttpError("Stubbed adapter method rejection"));
                upcomingEntitlement = mockGetEntitlementResponseModel({ validity: upcomingEntitlementValidity });
                resortTicketsServiceAdapterStub.onCall(0).resolves([
                    mockGetEntitlementResponseModel({
                        validity: {
                            valid_from_datetime: "",
                            valid_through_datetime: twiceLeadUpTimeInFuture
                        }
                    }),
                    upcomingEntitlement
                ]);
                statusCacheDeleteByGuestIdStub.resolves();

                statusDocument = await GetGuestEnrollmentStatusAndEligibilityService.deriveForGuestAndTravelParty(leadTpmId, resortAreaCode);
            });

            after(function() {
                sinon.reset();
            });

            it("Skips getting travel party data", function() {
                expect(travelPartyMembersServiceAdapterStub.called).to.be.false;
            });

            it("Indicates the lead TPM is not in the enrollment window", function() {
                expect(statusDocument.inEnrollmentWindow).to.be.false;
            });

            it("Includes fields from the nearest valid entitlement", function() {
                const expectedEnrollmentWindowStartDateTimeIso = DateTime.fromISO(upcomingEntitlement.validity?.valid_from_datetime ?? "").minus({ hours: env.enrollmentWindowLeadUpHours }).toISO();

                expect(statusDocument.enrollmentWindowStartDateTimeIso).to.equal(expectedEnrollmentWindowStartDateTimeIso);
                expect(statusDocument.entitlementValidFromDateTimeIso).to.equal(upcomingEntitlement.validity?.valid_from_datetime);
            });

            it("Deletes any existing enrollment status from the cache", function() {
                expect(statusCacheDeleteByGuestIdStub.args[0][0]).to.equal(leadTpmId);
            });
        });

        context("[Success] Lead TPM is too early and will need a time-traveling DeLorean to go back to the destination of the future", function() {
            let mockTravelPartyMembers: TravelPartyMemberResponseModel[];
            let statusDocument: GuestEnrollmentStatusAndEligibilityLogicModel;
            let leadTpmEntitlement: GetEntitlementResponseModel;

            before(async function() {
                mockTravelPartyMembers = [
                    TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel({ member_id: leadTpmId }),
                    TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel()
                ];
                travelPartyMembersServiceAdapterStub.resolves(mockTravelPartyMembers);
                biometricsServiceAdapterStub.rejects(new NotFoundHttpError("Stubbed adapter method rejection"));
                leadTpmEntitlement = mockGetEntitlementResponseModel({
                    validity: {
                        valid_from_datetime: "9999-09-09T09:09:09.999Z",
                        valid_through_datetime: "9999-09-09T09:09:09.999Z"
                    }
                });
                resortTicketsServiceAdapterStub.onCall(0).resolves([
                    leadTpmEntitlement
                ]);
                resortTicketsServiceAdapterStub.onCall(1).resolves([
                    mockGetEntitlementResponseModel({ validity: expiredEntitlementValidity })
                ]);
                statusCacheDeleteByGuestIdStub.resolves();

                statusDocument = await GetGuestEnrollmentStatusAndEligibilityService.deriveForGuestAndTravelParty(leadTpmId, resortAreaCode);
            });

            after(function() {
                sinon.reset();
            });

            it("Skips getting travel party data", function() {
                expect(mockTravelPartyMembers.length).to.be.greaterThan(1);
                expect(resortTicketsServiceAdapterStub.callCount).to.equal(1);
                expect(travelPartyMembersServiceAdapterStub.called).to.be.false;
                expect(statusDocument.travelParty.length).to.equal(0);
            });

            it("Indicates the lead TPM is not in the enrollment window", function() {
                expect(statusDocument.inEnrollmentWindow).to.be.false;
            });

            it("Includes fields that rely on entitlement data", function() {
                const expectedEnrollmentWindowStartDateTimeIso = DateTime.fromISO(leadTpmEntitlement.validity?.valid_from_datetime ?? "").minus({ hours: env.enrollmentWindowLeadUpHours }).toISO();

                expect(statusDocument.enrollmentWindowStartDateTimeIso).to.equal(expectedEnrollmentWindowStartDateTimeIso);
                expect(statusDocument.enrollmentWindowEndDateTimeIso).to.equal(leadTpmEntitlement.validity?.valid_through_datetime);
                expect(statusDocument.entitlementValidFromDateTimeIso).to.equal(leadTpmEntitlement.validity?.valid_from_datetime);
                expect(statusDocument.firstName).to.be.undefined;
                expect(statusDocument.lastName).to.be.undefined;
            });

            it("Deletes any existing enrollment status from the cache", function() {
                expect(statusCacheDeleteByGuestIdStub.args[0][0]).to.equal(leadTpmId);
            });

            it("Returns only lead TPM's status", function() {
                expect(statusDocument).to.be.an.instanceOf(GuestEnrollmentStatusAndEligibilityLogicModel);
                expect(statusDocument.guestId).to.equal(leadTpmId);
                expect(statusDocument.status).to.equal(GuestEnrollmentStatusEnum.UNENROLLED);
                expect(statusDocument.biometricsProfileId).to.be.undefined;
            });
        });

        context("[Failure] Lead TPM is in enrollment window but no travel party is found", function() {
            let caughtError: any;

            before(async function() {
                deriveStatusAndEligibilityStub = sinon.stub(GetGuestEnrollmentStatusAndEligibilityService as any, "deriveStatusAndEligibility");
                deriveStatusAndEligibilityStub.resolves(mockEnrollmentStatusAndEligibilityLogicModel());
                statusCacheDeleteByGuestIdStub.resolves();
                sinon.stub(TravelPartyMembersConnector.prototype, "getTravelParty").resolves(ConnectorMockUtility.emptyConnectorResponseModel({}));
                travelPartyMembersServiceAdapterStub.restore();

                try {
                    await GetGuestEnrollmentStatusAndEligibilityService.deriveForGuestAndTravelParty(leadTpmId, resortAreaCode);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
                travelPartyMembersServiceAdapterStub = sinon.stub(TravelPartyMembersServiceAdapter, "getTravelPartyByGuestId");
                deriveStatusAndEligibilityStub.restore();
            });

            it("Retains any cached enrollment status", function() {
                expect(statusCacheDeleteByGuestIdStub.called).to.be.false;
                expect(statusCacheSetByGuestIdStub.called).to.be.false;
            });

            it("Throws 404 TravelPartyNotFoundError", function() {
                expect(caughtError).to.be.an.instanceOf(TravelPartyNotFoundError);
            });
        });

        context("[Success] Lead TPM is in enrollment window but is the only member of the travel party", function() {
            let mockTravelPartyMembers: TravelPartyMemberResponseModel[];
            let enrollmentStatusAndEligibility: GuestEnrollmentStatusAndEligibilityLogicModel;

            before(async function() {
                resortTicketsServiceAdapterStub.resolves([
                    mockGetEntitlementResponseModel({ validity: withinLeadUpTimeEntitlementValidity })
                ]);
                biometricsServiceAdapterStub.rejects(new NotFoundHttpError("Stubbed adapter method rejection"));
                mockTravelPartyMembers = [
                    TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel({
                        member_id: leadTpmId,
                        contact: { first: "You-Know-Who", last: "Riddle" }
                    })
                ];
                travelPartyMembersServiceAdapterStub.resolves(mockTravelPartyMembers);
                enrollmentStatusAndEligibility = await GetGuestEnrollmentStatusAndEligibilityService.deriveForGuestAndTravelParty(leadTpmId, resortAreaCode);
            });

            after(function() {
                sinon.reset();
            });

            it("Derives lead TPM's identifying details", function() {
                expect(enrollmentStatusAndEligibility.guestId).to.equal(leadTpmId);
                expect(enrollmentStatusAndEligibility.biometricsProfileId).to.be.undefined;
                expect(enrollmentStatusAndEligibility.firstName).to.equal("You-Know-Who");
                expect(enrollmentStatusAndEligibility.lastName).to.equal("Riddle");
            });

            it("Derives lead TPM's enrollment details", function() {
                expect(enrollmentStatusAndEligibility.status).to.equal("UNENROLLED");
                expect(enrollmentStatusAndEligibility.inEnrollmentWindow).to.be.true,
                expect(enrollmentStatusAndEligibility.enrollmentWindowStartDateTimeIso).to.be.a("string").that.is.not.empty;
                expect(enrollmentStatusAndEligibility.enrollmentWindowEndDateTimeIso).to.be.a("string").that.is.not.empty;
                expect(enrollmentStatusAndEligibility.entitlementValidFromDateTimeIso).to.be.a("string").that.is.not.empty;
            });

            it("Derives empty travel party array", function() {
                expect(enrollmentStatusAndEligibility.travelParty).to.be.empty;
            });
        });

        context("[Success] Lead TPM is in enrollment window and there are travel party members with and without valid entitlements", function() {
            let mockTravelPartyMembers: TravelPartyMemberResponseModel[];
            let statusDocument: GuestEnrollmentStatusAndEligibilityLogicModel;
            let tpm2BiometricsProfileId: string;
            let tpm4BiometricsProfileId: string;
            let tpm1: TravelPartyMemberResponseModel;
            let tpm2: TravelPartyMemberResponseModel;
            let tpm3: TravelPartyMemberResponseModel;
            let tpm4: TravelPartyMemberResponseModel;
            let leadTpmEntitlement: GetEntitlementResponseModel;
            let leadTpmLaterEntitlement: GetEntitlementResponseModel;
            let tpm1Entitlement: GetEntitlementResponseModel;
            let tpm1EndLaterEntitlement: GetEntitlementResponseModel;
            let tpm2Entitlement: GetEntitlementResponseModel;
            let tpm2StartLaterEntitlement: GetEntitlementResponseModel;
            let tpm3Entitlement: GetEntitlementResponseModel;
            let mockStatusCache: GuestEnrollmentStatusRedisModel;
            let statusGetIndividualSpy: SinonSpy;

            before(async function() {
                tpm1 = TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel({
                    contact: { first: "Antonin", last: "Dolohov" }
                });
                tpm2 = TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel({
                    contact: { first: "Bellatrix", last: "Lestrange" }
                });
                tpm3 = TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel({
                    contact: { first: "Draco", last: "Malfoy" }
                });
                tpm4 = TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel({
                    contact: { first: "Bartemius", last: "Crouch Jr." }
                });
                mockTravelPartyMembers = [
                    TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel({
                        member_id: leadTpmId,
                        contact: { first: "You-Know-Who", last: "Riddle" }
                    }),
                    tpm1,
                    tpm2,
                    tpm3,
                    tpm4
                ];
                travelPartyMembersServiceAdapterStub.resolves(mockTravelPartyMembers);
                tpm2BiometricsProfileId = FieldsMockUtility.guestId();
                tpm4BiometricsProfileId = FieldsMockUtility.guestId();
                biometricsServiceAdapterStub.rejects(new NotFoundHttpError("Stubbed adapter method rejection"));
                biometricsServiceAdapterStub.onCall(2).resolves(mockGetBiometricProfileResponseModel({
                    id: tpm2BiometricsProfileId
                }));
                biometricsServiceAdapterStub.onCall(4).resolves(mockGetBiometricProfileResponseModel({
                    id: tpm4BiometricsProfileId
                }));
                leadTpmEntitlement = mockGetEntitlementResponseModel({
                    validity: inLongestEnrollmentWindowEntitlementValidity
                });
                leadTpmLaterEntitlement = mockGetEntitlementResponseModel({
                    validity: withinLeadUpTimeEntitlementValidity
                });
                tpm1Entitlement = mockGetEntitlementResponseModel({
                    validity: inEnrollmentWindowEntitlementValidity
                });
                tpm1EndLaterEntitlement = mockGetEntitlementResponseModel({
                    ...tpm1Entitlement,
                    validity: inLongestEnrollmentWindowEntitlementValidity
                });
                tpm2Entitlement = mockGetEntitlementResponseModel({
                    validity: inLongestEnrollmentWindowEntitlementValidity
                });
                tpm2StartLaterEntitlement = mockGetEntitlementResponseModel({
                    ...tpm2Entitlement,
                    validity: withinLeadUpTimeEntitlementValidity
                });
                tpm3Entitlement = mockGetEntitlementResponseModel({
                    validity: inEnrollmentWindowEntitlementValidity
                });
                resortTicketsServiceAdapterStub.onCall(0).resolves([
                    leadTpmLaterEntitlement,
                    leadTpmEntitlement
                ]);
                resortTicketsServiceAdapterStub.onCall(1).resolves([
                    tpm1Entitlement,
                    tpm1EndLaterEntitlement
                ]);
                resortTicketsServiceAdapterStub.onCall(2).resolves([
                    tpm2Entitlement,
                    tpm2StartLaterEntitlement
                ]);
                resortTicketsServiceAdapterStub.onCall(3).resolves([
                    tpm3Entitlement,
                    mockGetEntitlementResponseModel({
                        validity: upcomingEntitlementValidity
                    }),
                    mockGetEntitlementResponseModel({
                        validity: {
                            valid_from_datetime: "0",
                            valid_through_datetime: twiceLeadUpTimeInFuture
                        }
                    }),
                    mockGetEntitlementResponseModel({
                        validity: {
                            valid_from_datetime: halfLeadUpTimeInFuture,
                            valid_through_datetime: undefined
                        }
                    })
                ]);
                resortTicketsServiceAdapterStub.onCall(4).resolves([
                    mockGetEntitlementResponseModel({
                        validity: {
                            valid_from_datetime: twiceLeadUpTimeInPast,
                            valid_through_datetime: undefined
                        }
                    }),
                    mockGetEntitlementResponseModel({
                        validity: {
                            valid_from_datetime: undefined,
                            valid_through_datetime: undefined
                        }
                    }),
                    mockGetEntitlementResponseModel({
                        validity: {
                            valid_from_datetime: "",
                            valid_through_datetime: halfLeadUpTimeInFuture
                        }
                    })
                ]);
                mockStatusCache = mockGuestEnrollmentStatusRedisModel({
                    guestId: leadTpmId,
                    status: GuestEnrollmentStatusEnum.UNENROLLED,
                    travelParty: [
                        {
                            guestId: tpm1.member_id,
                            status: GuestEnrollmentStatusEnum.PENDING
                        },
                        {
                            guestId: tpm2.member_id,
                            status: GuestEnrollmentStatusEnum.PENDING
                        },
                        {
                            guestId: tpm4.member_id,
                            status: GuestEnrollmentStatusEnum.PENDING
                        }
                    ]
                });
                statusCacheGetByGuestIdStub.resolves(mockStatusCache);
                statusCacheGetByGuestIdStub.onCall(2).resolves();
                // needed in order to check return value for each TPM
                statusGetIndividualStub.restore();
                statusGetIndividualSpy = sinon.spy(EnrollmentStatusRedisAdapter, "getIndividualStatus");

                statusDocument = await GetGuestEnrollmentStatusAndEligibilityService.deriveForGuestAndTravelParty(leadTpmId, resortAreaCode);
            });

            after(function() {
                sinon.reset();
                statusGetIndividualSpy.restore();
                statusGetIndividualStub = sinon.stub(EnrollmentStatusRedisAdapter, "getIndividualStatus");
            });

            it("Derives lead TPM's enrollment window from valid entitlement that starts earlier (with same end)", function() {
                const expectedEarlier = DateTime.fromISO(leadTpmEntitlement.validity?.valid_from_datetime ?? "");
                const expectedLater = DateTime.fromISO(leadTpmLaterEntitlement.validity?.valid_from_datetime ?? "");

                expect(expectedEarlier < expectedLater).to.be.true;
                expect(statusDocument.entitlementValidFromDateTimeIso).to.equal(leadTpmEntitlement.validity?.valid_from_datetime);
            });

            it("Derives first TPM's enrollment window from valid entitlement that ends earlier (with same start)", function() {
                const expectedEndEarlier = DateTime.fromISO(tpm1Entitlement.validity?.valid_through_datetime ?? "");
                const expectedEndLater = DateTime.fromISO(tpm1EndLaterEntitlement.validity?.valid_through_datetime ?? "");

                expect(expectedEndEarlier < expectedEndLater).to.be.true;
                expect(statusDocument.entitlementValidFromDateTimeIso).to.equal(tpm1Entitlement.validity?.valid_from_datetime);
            });

            it("Derives second TPM's enrollment window from valid entitlement that starts earlier (with same end)", function() {
                const expectedStartEarlier = DateTime.fromISO(tpm2Entitlement.validity?.valid_from_datetime ?? "");
                const expectedStartLater = DateTime.fromISO(tpm2StartLaterEntitlement.validity?.valid_from_datetime ?? "");

                expect(expectedStartEarlier < expectedStartLater).to.be.true;
                expect(statusDocument.entitlementValidFromDateTimeIso).to.equal(tpm2Entitlement.validity?.valid_from_datetime);
            });

            it("Excludes lead TPM from travelParty", function() {
                expect(mockTravelPartyMembers.length).to.be.greaterThan(1);
                expect(statusDocument.travelParty.find(({ guestId: memberId }) => memberId === leadTpmId)).to.be.undefined;
            });

            it("Reads from cache for guests without a biometrics profile", async function() {
                expect(statusGetIndividualSpy.callCount).to.equal(3);
                expect(statusCacheGetByGuestIdStub.callCount).to.equal(3);
                expect(statusGetIndividualSpy.args[0][1]).to.be.undefined;
                expect(statusGetIndividualSpy.args[1][1]).to.equal(tpm1.member_id);

                const tpm3CachedStatus = await statusGetIndividualSpy.returnValues[2];

                expect(tpm3CachedStatus).to.be.null;
            });

            it("Caches enrollment status including TPM added since previously cached", function() {
                const setByGuestIdArgs = statusCacheSetByGuestIdStub.args[0];

                expect(setByGuestIdArgs[0]).to.equal(leadTpmId);
                expect(setByGuestIdArgs[1]).to.be.an.instanceOf(GuestEnrollmentStatusRedisModel);
                expect(setByGuestIdArgs[1].travelParty.length).to.equal(mockTravelPartyMembers.length - 1);
                expect(setByGuestIdArgs[2]).to.be.a("number");
            });

            it("Returns lead TPM's status", function() {
                expect(statusDocument).to.be.an.instanceOf(GuestEnrollmentStatusAndEligibilityLogicModel);
                expect(statusDocument.guestId).to.equal(leadTpmId);
                expect(statusDocument.status).to.equal(GuestEnrollmentStatusEnum.UNENROLLED);
                expect(statusDocument.biometricsProfileId).to.be.undefined;

                const expectedEnrollmentWindowStartDateTimeIso = DateTime.fromISO(leadTpmEntitlement.validity?.valid_from_datetime ?? "").minus({ hours: env.enrollmentWindowLeadUpHours }).toISO();

                expect(statusDocument.inEnrollmentWindow).to.be.true;
                expect(statusDocument.enrollmentWindowStartDateTimeIso).to.equal(expectedEnrollmentWindowStartDateTimeIso);
                expect(statusDocument.enrollmentWindowStartDateTimeIso).to.equal(expectedEnrollmentWindowStartDateTimeIso);
                expect(statusDocument.enrollmentWindowEndDateTimeIso).to.equal(leadTpmEntitlement.validity?.valid_through_datetime);
                expect(statusDocument.entitlementValidFromDateTimeIso).to.equal(leadTpmEntitlement.validity?.valid_from_datetime);
                expect(statusDocument.firstName).to.be.a("string").that.equals("You-Know-Who");
                expect(statusDocument.lastName).to.be.a("string").that.equal("Riddle");
            });

            it("Checks for biometric profiles for lead TPM and all travel party members", function() {
                expect(biometricsServiceAdapterStub.getCall(0).args[1]).to.equal(leadTpmId);
                expect(biometricsServiceAdapterStub.getCall(1).args[1]).to.equal(tpm1.member_id);
                expect(biometricsServiceAdapterStub.getCall(2).args[1]).to.equal(tpm2.member_id);
                expect(biometricsServiceAdapterStub.getCall(3).args[1]).to.equal(tpm3.member_id);
                expect(biometricsServiceAdapterStub.getCall(4).args[1]).to.equal(tpm4.member_id);
            });

            it("Returns travel party members' status", function() {
                expect(statusDocument.travelParty.length).to.equal(mockTravelPartyMembers.length - 1);

                const tpm1StatusDocument = statusDocument.travelParty[0];
                const tpm1ExpectedEnrollmentWindowStartDateTimeIso = DateTime.fromISO(tpm1Entitlement.validity?.valid_from_datetime ?? "").minus({ hours: env.enrollmentWindowLeadUpHours }).toISO();

                expect(tpm1StatusDocument).to.be.an.instanceOf(EnrollmentStatusAndEligibilityLogicModel);
                expect(tpm1StatusDocument.guestId).to.equal(tpm1.member_id);
                expect(tpm1StatusDocument.status).to.equal(GuestEnrollmentStatusEnum.PENDING);
                expect(tpm1StatusDocument.biometricsProfileId).to.be.undefined;
                expect(tpm1StatusDocument.inEnrollmentWindow).to.be.true;
                expect(tpm1StatusDocument.enrollmentWindowStartDateTimeIso).to.equal(tpm1ExpectedEnrollmentWindowStartDateTimeIso);
                expect(tpm1StatusDocument.enrollmentWindowEndDateTimeIso).to.equal(tpm1Entitlement.validity?.valid_through_datetime);
                expect(tpm1StatusDocument.entitlementValidFromDateTimeIso).to.equal(tpm1Entitlement.validity?.valid_from_datetime);
                expect(tpm1StatusDocument.firstName).to.be.a("string").that.equals(tpm1.contact.first);
                expect(tpm1StatusDocument.lastName).to.be.a("string").that.equal(tpm1.contact.last);

                const tpm2StatusDocument = statusDocument.travelParty[1];
                const tpm2ExpectedEnrollmentWindowStartDateTimeIso = DateTime.fromISO(tpm2Entitlement.validity?.valid_from_datetime ?? "").minus({ hours: env.enrollmentWindowLeadUpHours }).toISO();

                expect(tpm2StatusDocument).to.be.an.instanceOf(EnrollmentStatusAndEligibilityLogicModel);
                expect(tpm2StatusDocument.guestId).to.equal(tpm2.member_id);
                expect(tpm2StatusDocument.status).to.equal(GuestEnrollmentStatusEnum.ENROLLED);
                expect(tpm2StatusDocument.biometricsProfileId).to.equal(tpm2BiometricsProfileId);
                expect(tpm2StatusDocument.inEnrollmentWindow).to.be.true;
                expect(tpm2StatusDocument.enrollmentWindowStartDateTimeIso).to.equal(tpm2ExpectedEnrollmentWindowStartDateTimeIso);
                expect(tpm2StatusDocument.enrollmentWindowEndDateTimeIso).to.equal(tpm2Entitlement.validity?.valid_through_datetime);
                expect(tpm2StatusDocument.entitlementValidFromDateTimeIso).to.equal(tpm2Entitlement.validity?.valid_from_datetime);
                expect(tpm2StatusDocument.firstName).to.be.a("string").that.equals(tpm2.contact.first);
                expect(tpm2StatusDocument.lastName).to.be.a("string").that.equal(tpm2.contact.last);

                const tpm3StatusDocument = statusDocument.travelParty[2];
                const tpm3ExpectedEnrollmentWindowStartDateTimeIso = DateTime.fromISO(tpm3Entitlement.validity?.valid_from_datetime ?? "").minus({ hours: env.enrollmentWindowLeadUpHours }).toISO();

                expect(tpm3StatusDocument).to.be.an.instanceOf(EnrollmentStatusAndEligibilityLogicModel);
                expect(tpm3StatusDocument.guestId).to.equal(tpm3.member_id);
                expect(tpm3StatusDocument.status).to.equal(GuestEnrollmentStatusEnum.UNENROLLED);
                expect(tpm3StatusDocument.biometricsProfileId).to.be.undefined;
                expect(tpm3StatusDocument.inEnrollmentWindow).to.be.true;
                expect(tpm3StatusDocument.enrollmentWindowStartDateTimeIso).to.equal(tpm3ExpectedEnrollmentWindowStartDateTimeIso);
                expect(tpm3StatusDocument.enrollmentWindowEndDateTimeIso).to.equal(tpm3Entitlement.validity?.valid_through_datetime);
                expect(tpm3StatusDocument.entitlementValidFromDateTimeIso).to.equal(tpm3Entitlement.validity?.valid_from_datetime);
                expect(tpm3StatusDocument.firstName).to.be.a("string").that.equals(tpm3.contact.first);
                expect(tpm3StatusDocument.lastName).to.be.a("string").that.equal(tpm3.contact.last);

                const tpm4StatusDocument = statusDocument.travelParty[3];

                expect(tpm4StatusDocument).to.be.an.instanceOf(EnrollmentStatusAndEligibilityLogicModel);
                expect(tpm4StatusDocument.guestId).to.equal(tpm4.member_id);
                expect(tpm4StatusDocument.status).to.equal(GuestEnrollmentStatusEnum.ENROLLED);
                expect(tpm4StatusDocument.biometricsProfileId).to.equal(tpm4BiometricsProfileId);
                expect(tpm4StatusDocument.inEnrollmentWindow).to.be.false;
                expect(tpm4StatusDocument.enrollmentWindowEndDateTimeIso).to.be.undefined;
                expect(tpm4StatusDocument.enrollmentWindowStartDateTimeIso).to.be.undefined;
                expect(tpm4StatusDocument.entitlementValidFromDateTimeIso).to.be.undefined;
                expect(tpm4.contact.first).to.be.a("string");
                expect(tpm4.contact.last).to.be.a("string");
                expect(tpm4StatusDocument.firstName).to.be.undefined;
                expect(tpm4StatusDocument.lastName).to.be.undefined;
            });
        });

        context("[Success] Lead TPM is in enrollment window, there are additional travel party members, but without entitlements", function() {
            let mockTravelPartyMembers: TravelPartyMemberResponseModel[];
            let tpm1: TravelPartyMemberResponseModel;
            let tpm2: TravelPartyMemberResponseModel;
            let leadTpmEntitlement: GetEntitlementResponseModel;
            let enrollmentStatusAndEligibility: GuestEnrollmentStatusAndEligibilityLogicModel;

            before(async function() {
                biometricsServiceAdapterStub.rejects(new NotFoundHttpError("Stubbed adapter method rejection"));
                tpm1 = TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel({
                    contact: { first: "Antonin", last: "Dolohov" }
                });
                tpm2 = TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel({
                    contact: { first: "Bellatrix", last: "Lestrange" }
                });
                mockTravelPartyMembers = [
                    TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel({
                        member_id: leadTpmId,
                        contact: { first: "You-Know-Who", last: "Riddle" }
                    }),
                    tpm1,
                    tpm2
                ];
                travelPartyMembersServiceAdapterStub.resolves(mockTravelPartyMembers);
                leadTpmEntitlement = mockGetEntitlementResponseModel({
                    validity: withinLeadUpTimeEntitlementValidity
                });
                resortTicketsServiceAdapterStub.resolves([]);
                resortTicketsServiceAdapterStub.onCall(0).resolves([
                    leadTpmEntitlement
                ]);
                enrollmentStatusAndEligibility = await GetGuestEnrollmentStatusAndEligibilityService.deriveForGuestAndTravelParty(leadTpmId, resortAreaCode);
            });

            after(function() {
                sinon.reset();
            });

            it("Derives lead TPM's identifying details", function() {
                expect(enrollmentStatusAndEligibility.guestId).to.equal(leadTpmId);
                expect(enrollmentStatusAndEligibility.biometricsProfileId).to.be.undefined;
                expect(enrollmentStatusAndEligibility.firstName).to.equal("You-Know-Who");
                expect(enrollmentStatusAndEligibility.lastName).to.equal("Riddle");
            });

            it("Derives lead TPM's enrollment details", function() {
                expect(enrollmentStatusAndEligibility.status).to.equal("UNENROLLED");
                expect(enrollmentStatusAndEligibility.inEnrollmentWindow).to.be.true,
                expect(enrollmentStatusAndEligibility.enrollmentWindowStartDateTimeIso).to.be.a("string").that.is.not.empty;
                expect(enrollmentStatusAndEligibility.enrollmentWindowEndDateTimeIso).to.be.a("string").that.is.not.empty;
                expect(enrollmentStatusAndEligibility.entitlementValidFromDateTimeIso).to.be.a("string").that.is.not.empty;
            });

            it("Derives falsy travel party member details", function() {
                expect(enrollmentStatusAndEligibility.travelParty.length).to.equal(2);
                expect(enrollmentStatusAndEligibility.travelParty[0].status).to.equal("UNENROLLED");
                expect(enrollmentStatusAndEligibility.travelParty[0].biometricsProfileId).to.be.undefined;
                expect(enrollmentStatusAndEligibility.travelParty[0].inEnrollmentWindow).to.be.false,
                expect(enrollmentStatusAndEligibility.travelParty[0].enrollmentWindowStartDateTimeIso).to.be.undefined;
                expect(enrollmentStatusAndEligibility.travelParty[0].enrollmentWindowEndDateTimeIso).to.be.undefined;
                expect(enrollmentStatusAndEligibility.travelParty[0].entitlementValidFromDateTimeIso).to.be.undefined;
                expect(enrollmentStatusAndEligibility.travelParty[0].firstName).to.be.undefined;
                expect(enrollmentStatusAndEligibility.travelParty[0].lastName).to.be.undefined;
                expect(enrollmentStatusAndEligibility.travelParty[1].status).to.equal("UNENROLLED");
                expect(enrollmentStatusAndEligibility.travelParty[1].biometricsProfileId).to.be.undefined;
                expect(enrollmentStatusAndEligibility.travelParty[1].inEnrollmentWindow).to.be.false,
                expect(enrollmentStatusAndEligibility.travelParty[1].enrollmentWindowStartDateTimeIso).to.be.undefined;
                expect(enrollmentStatusAndEligibility.travelParty[1].enrollmentWindowEndDateTimeIso).to.be.undefined;
                expect(enrollmentStatusAndEligibility.travelParty[1].entitlementValidFromDateTimeIso).to.be.undefined;
                expect(enrollmentStatusAndEligibility.travelParty[1].firstName).to.be.undefined;
                expect(enrollmentStatusAndEligibility.travelParty[1].lastName).to.be.undefined;
            });
        });

        context("[Success] The enrollment status is not cached when trying to get it for guests without a biometrics profile", function() {
            let mockTravelPartyMembers: TravelPartyMemberResponseModel[];
            let statusDocument: GuestEnrollmentStatusAndEligibilityLogicModel;
            let tpm: TravelPartyMemberResponseModel;
            let statusGetIndividualSpy: SinonSpy;
            let caughtServiceError: unknown;

            before(async function() {
                tpm = TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel();
                mockTravelPartyMembers = [
                    TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel({ member_id: leadTpmId }),
                    tpm
                ];
                travelPartyMembersServiceAdapterStub.resolves(mockTravelPartyMembers);
                biometricsServiceAdapterStub.rejects(new NotFoundHttpError("Stubbed adapter method rejection"));
                resortTicketsServiceAdapterStub.onCall(0).resolves([mockGetEntitlementResponseModel({
                    validity: inLongestEnrollmentWindowEntitlementValidity
                })]);
                resortTicketsServiceAdapterStub.onCall(1).resolves([mockGetEntitlementResponseModel({
                    validity: inEnrollmentWindowEntitlementValidity
                })]);
                statusCacheGetByGuestIdStub.rejects(new NotFoundRedisError("Stubbed adapter method rejection", `enrollment-status-${leadTpmId}`));
                // needed in order to let error bubble up from redis adapter
                statusGetIndividualStub.restore();
                statusGetIndividualSpy = sinon.spy(EnrollmentStatusRedisAdapter, "getIndividualStatus");

                try {
                    statusDocument = await GetGuestEnrollmentStatusAndEligibilityService.deriveForGuestAndTravelParty(leadTpmId, resortAreaCode);
                } catch (error) {
                    caughtServiceError = error;
                }
            });

            after(function() {
                sinon.reset();
                statusGetIndividualSpy.restore();
                statusGetIndividualStub = sinon.stub(EnrollmentStatusRedisAdapter, "getIndividualStatus");
            });

            it("Ignores NotFoundRedisError thrown by the adapter", async function() {
                let caughtRedisNotFoundError: unknown;

                try {
                    await statusGetIndividualSpy.returnValues[0];
                } catch (error) {
                    caughtRedisNotFoundError = error;
                }

                expect(caughtRedisNotFoundError).to.be.an.instanceOf(NotFoundRedisError);
                expect(caughtServiceError).to.be.undefined;
                expect(statusGetIndividualSpy.callCount).to.equal(2);
                expect(statusCacheGetByGuestIdStub.callCount).to.equal(2);
                expect(statusGetIndividualSpy.args[0][1]).to.be.undefined;
                expect(statusGetIndividualSpy.args[1][1]).to.equal(tpm.member_id);

            });

            it("Caches enrollment status", function() {
                const setByGuestIdArgs = statusCacheSetByGuestIdStub.args[0];

                expect(setByGuestIdArgs[0]).to.equal(leadTpmId);
                expect(setByGuestIdArgs[1]).to.be.an.instanceOf(GuestEnrollmentStatusRedisModel);
                expect(setByGuestIdArgs[1].travelParty.length).to.equal(mockTravelPartyMembers.length - 1);
                expect(setByGuestIdArgs[2]).to.be.a("number");
            });

            it("Returns lead TPM's status", function() {
                expect(statusDocument).to.be.an.instanceOf(GuestEnrollmentStatusAndEligibilityLogicModel);
                expect(statusDocument.guestId).to.equal(leadTpmId);
                expect(statusDocument.status).to.equal(GuestEnrollmentStatusEnum.UNENROLLED);
                expect(statusDocument.biometricsProfileId).to.be.undefined;
            });

            it("Returns travel party member's status", function() {
                expect(statusDocument.travelParty.length).to.equal(mockTravelPartyMembers.length - 1);

                const tpmStatusDocument = statusDocument.travelParty[0];

                expect(tpmStatusDocument).to.be.an.instanceOf(EnrollmentStatusAndEligibilityLogicModel);
                expect(tpmStatusDocument.guestId).to.equal(tpm.member_id);
                expect(tpmStatusDocument.status).to.equal(GuestEnrollmentStatusEnum.UNENROLLED);
                expect(tpmStatusDocument.biometricsProfileId).to.be.undefined;
            });
        });

        context("[Failure] There is an error other than NotFoundRedisError when getting the cached enrollment status", function() {
            let mockTravelPartyMembers: TravelPartyMemberResponseModel[];
            let statusDocument: GuestEnrollmentStatusAndEligibilityLogicModel;
            let tpm: TravelPartyMemberResponseModel;
            let statusGetIndividualSpy: SinonSpy;
            let caughtServiceError: unknown;

            before(async function() {
                tpm = TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel();
                mockTravelPartyMembers = [
                    TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel({ member_id: leadTpmId }),
                    tpm
                ];
                travelPartyMembersServiceAdapterStub.resolves(mockTravelPartyMembers);
                biometricsServiceAdapterStub.rejects(new NotFoundHttpError("Stubbed adapter method rejection"));
                resortTicketsServiceAdapterStub.onCall(0).resolves([mockGetEntitlementResponseModel({
                    validity: inLongestEnrollmentWindowEntitlementValidity
                })]);
                resortTicketsServiceAdapterStub.onCall(1).resolves([mockGetEntitlementResponseModel({
                    validity: inEnrollmentWindowEntitlementValidity
                })]);
                statusCacheGetByGuestIdStub.rejects(new ConnectionTimeoutRedisError());
                // needed in order to let error bubble up from redis adapter
                statusGetIndividualStub.restore();
                statusGetIndividualSpy = sinon.spy(EnrollmentStatusRedisAdapter, "getIndividualStatus");

                try {
                    statusDocument = await GetGuestEnrollmentStatusAndEligibilityService.deriveForGuestAndTravelParty(leadTpmId, resortAreaCode);
                } catch (error) {
                    caughtServiceError = error;
                }
            });

            after(function() {
                sinon.reset();
                statusGetIndividualSpy.restore();
                statusGetIndividualStub = sinon.stub(EnrollmentStatusRedisAdapter, "getIndividualStatus");
            });

            it("Re-throws the error that is not a NotFoundRedisError", async function() {
                let caughtRedisNotFoundError: unknown;

                try {
                    await statusGetIndividualSpy.returnValues[0];
                } catch (error) {
                    caughtRedisNotFoundError = error;
                }

                expect(caughtRedisNotFoundError).to.not.be.an.instanceOf(NotFoundRedisError);
                expect(caughtServiceError).to.exist;
                expect(statusGetIndividualSpy.callCount).to.equal(1);
                expect(statusCacheGetByGuestIdStub.callCount).to.equal(1);
                expect(statusGetIndividualSpy.args[0][1]).to.be.undefined;

            });

            it("Does not cache", function() {
                expect(statusCacheSetByGuestIdStub.called).to.be.false;
            });

            it("Does not return enrollment status", function() {
                expect(statusDocument).to.not.exist;
            });
        });

        context("[Failure] There is an error other than 404 Not Found when checking if the lead TPM has a biometrics profile", function() {
            let mockTravelPartyMembers: TravelPartyMemberResponseModel[];
            let statusDocument: GuestEnrollmentStatusAndEligibilityLogicModel;
            let caughtError: any;

            before(async function() {
                mockTravelPartyMembers = [
                    TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel({ member_id: leadTpmId }),
                    TravelPartyMembersCrudMockUtility.travelPartyMemberResponseModel()
                ];
                travelPartyMembersServiceAdapterStub.resolves(mockTravelPartyMembers);
                biometricsServiceAdapterStub.rejects(new UnknownHttpBusinessError({}));
                resortTicketsServiceAdapterStub.resolves([
                    mockGetEntitlementResponseModel({ validity: withinLeadUpTimeEntitlementValidity })
                ]);

                try {
                    statusDocument = await GetGuestEnrollmentStatusAndEligibilityService.deriveForGuestAndTravelParty(leadTpmId, resortAreaCode);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Retains any cached enrollment status", function() {
                expect(statusCacheDeleteByGuestIdStub.called).to.be.false;
                expect(statusCacheSetByGuestIdStub.called).to.be.false;
            });

            it("Re-throws error caught from ms-biometrics", function() {
                expect(caughtError).to.be.an.instanceOf(UnknownHttpBusinessError);
            });
        });
    });
});
