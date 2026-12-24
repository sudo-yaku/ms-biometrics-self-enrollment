import { ErrorHandlingUtility } from "@udx-node/error-handling";
import { RedisConnector } from "@udx-node/redis-connector";
import { FieldsMockUtility } from "@udx-node/testing";
import { expect } from "chai";
import sinon, { SinonStub } from "sinon";
import { GuestEnrollmentStatusEnum } from "../../../enums/guest-enrollment-status.enum";
import { GuestEnrollmentStatusRedisModel } from "../../../models/adapters/redis/guest-enrollment-status.redis.model";
import { mockGuestEnrollmentStatusRedisModel } from "../../../test-utilities/mocks/enrollment-status-redis.mock";
import { EnrollmentStatusRedisAdapter } from "../enrollment-status.redis.adapter";

const ttlMs = 42;

describe("[Adapter] EnrollmentStatusRedisAdapter", function() {
    describe("[Method] getByGuestId", function() {
        let getStub: SinonStub;
        let guestId: string;

        before(function() {
            getStub = sinon.stub(RedisConnector.prototype, "get");
            guestId = FieldsMockUtility.guestId();
        });

        after(function() {
            sinon.restore();
        });

        context("[Success] A guest ID is submitted", function() {
            let response: any;
            let mockStatusCache: GuestEnrollmentStatusRedisModel;

            before(async function() {
                mockStatusCache = mockGuestEnrollmentStatusRedisModel();
                getStub.resolves(mockStatusCache);
                response = await EnrollmentStatusRedisAdapter.getByGuestId(guestId);
            });

            after(function() {
                sinon.reset();
            });

            it("returns the status cache for that guest ID", function() {
                expect(response).to.equal(mockStatusCache);
            });
        });

        context("[Failure] The Redis connector throws an error", function() {
            let errorResponse: any;

            before(async function() {
                getStub.rejects();

                try {
                    await EnrollmentStatusRedisAdapter.getByGuestId(guestId);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("catches the connector error and throws a UDX error", function() {
                expect(ErrorHandlingUtility.isUdxError(errorResponse)).to.be.true;
            });
        });

        context("[Failure] A guest ID is submitted but the status has not been cached", function() {
            let response: any;
            let errorResponse: any;

            before(async function() {
                getStub.resolves(null);

                try {
                    response = await EnrollmentStatusRedisAdapter.getByGuestId(guestId);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("does not error", function() {
                expect(errorResponse).to.be.undefined;
            });

            it("returns null", function() {
                expect(response).to.not.be.undefined;
                expect(response).to.be.null;
            });
        });
    });

    describe("[Method] getIndividualStatus", function() {
        let getStub: SinonStub;
        let guestId: string;

        before(function() {
            getStub = sinon.stub(RedisConnector.prototype, "get");
            guestId = FieldsMockUtility.guestId();
        });

        after(function() {
            sinon.restore();
        });

        context("[Success] A guest ID is submitted", function() {
            let response: any;
            let mockStatusCache: GuestEnrollmentStatusRedisModel;

            before(async function() {
                mockStatusCache = mockGuestEnrollmentStatusRedisModel();
                getStub.resolves(mockStatusCache);
                response = await EnrollmentStatusRedisAdapter.getIndividualStatus(guestId);
            });

            after(function() {
                sinon.reset();
            });

            it("returns the status cache for that guest ID", function() {
                expect(response).to.equal(mockStatusCache.status);
            });
        });

        context("[Success] A guest ID and travel party member ID is submitted", function() {
            let response: any;
            let mockStatusCache: GuestEnrollmentStatusRedisModel;

            before(async function() {
                mockStatusCache = mockGuestEnrollmentStatusRedisModel();
                getStub.resolves(mockStatusCache);
                response = await EnrollmentStatusRedisAdapter.getIndividualStatus(guestId, mockStatusCache.travelParty[0].guestId);
            });

            after(function() {
                sinon.reset();
            });

            it("returns the status cache for that guest ID", function() {
                expect(response).to.equal(mockStatusCache.travelParty[0].status);
            });
        });

        context("[Failure] The Redis connector throws an error", function() {
            let errorResponse: any;

            before(async function() {
                getStub.rejects();

                try {
                    await EnrollmentStatusRedisAdapter.getIndividualStatus(guestId);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("catches the connector error and throws a UDX error", function() {
                expect(ErrorHandlingUtility.isUdxError(errorResponse)).to.be.true;
            });
        });

        /*
        context("[Failure] A guest ID is submitted but the status has not been cached", function() {
            let response: any;
            let errorResponse: any;

            before(async function() {
                getStub.resolves(null);

                try {
                    response = await EnrollmentStatusRedisAdapter.getByGuestId(guestId);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("does not error", function() {
                expect(errorResponse).to.be.undefined;
            });

            it("returns null", function() {
                expect(response).to.not.be.undefined;
                expect(response).to.be.null;
            });
        });
        */
    });

    describe("[Method] setByGuestId", function() {
        let createOrUpdateStub: SinonStub;
        let guestId: string;

        before(function() {
            createOrUpdateStub = sinon.stub(RedisConnector.prototype, "createOrUpdate");
            guestId = FieldsMockUtility.guestId();
        });

        after(function() {
            sinon.restore();
        });

        context("[Success] A guest ID, status cache, and TTL are submitted", function() {
            let errorResponse: any;
            let mockStatusCache: GuestEnrollmentStatusRedisModel;

            before(async function() {
                mockStatusCache = mockGuestEnrollmentStatusRedisModel();
                createOrUpdateStub.resolves();

                try {
                    await EnrollmentStatusRedisAdapter.setByGuestId(guestId, mockStatusCache, ttlMs);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("caches without error", function() {
                expect(errorResponse).to.be.undefined;
            });
        });

        context("[Success] A guest ID and status cache are submitted", function() {
            let errorResponse: any;
            let mockStatusCache: GuestEnrollmentStatusRedisModel;

            before(async function() {
                mockStatusCache = mockGuestEnrollmentStatusRedisModel();
                createOrUpdateStub.resolves();

                try {
                    await EnrollmentStatusRedisAdapter.setByGuestId(guestId, mockStatusCache);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("caches without error", function() {
                expect(errorResponse).to.be.undefined;
            });
        });

        context("[Failure] The Redis connector throws an error", function() {
            let errorResponse: any;
            let mockStatusCache: GuestEnrollmentStatusRedisModel;

            before(async function() {
                mockStatusCache = mockGuestEnrollmentStatusRedisModel();
                createOrUpdateStub.rejects();

                try {
                    await EnrollmentStatusRedisAdapter.setByGuestId(guestId, mockStatusCache, ttlMs);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("catches the connector error and throws a UDX error", function() {
                expect(ErrorHandlingUtility.isUdxError(errorResponse)).to.be.true;
            });
        });
    });

    describe("[Method] deleteByGuestId", function() {
        let deleteStub: SinonStub;
        let guestId: string;

        before(function() {
            deleteStub = sinon.stub(RedisConnector.prototype, "delete");
            guestId = FieldsMockUtility.guestId();
        });

        after(function() {
            sinon.restore();
        });

        context("[Success] A guest ID is submitted", function() {
            let errorResponse: any;

            before(async function() {
                deleteStub.resolves();

                try {
                    await EnrollmentStatusRedisAdapter.deleteByGuestId(guestId);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("deletes without error", function() {
                expect(errorResponse).to.be.undefined;
            });
        });

        context("[Failure] The Redis connector throws an error", function() {
            let errorResponse: any;

            before(async function() {
                deleteStub.rejects();

                try {
                    await EnrollmentStatusRedisAdapter.deleteByGuestId(guestId);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("catches the connector error and throws a UDX error", function() {
                expect(ErrorHandlingUtility.isUdxError(errorResponse)).to.be.true;
            });
        });
    });
});
