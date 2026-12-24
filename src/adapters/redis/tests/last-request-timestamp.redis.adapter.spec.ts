import { RedisConnector } from "@udx-node/redis-connector";
import { FieldsMockUtility } from "@udx-node/testing";
import { expect } from "chai";
import sinon, { SinonStub } from "sinon";
import { LastRequestTimestampRedisAdapter } from "../last-request-timestamp.redis.adapter";

describe("[Adapter] LastRequestTimestampRedisAdapter", function() {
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

        context("[Success] A guest ID is given", function() {
            let errorResponse: any;
            before(async function() {
                createOrUpdateStub.resolves();
                try {
                    await LastRequestTimestampRedisAdapter.setByGuestId(guestId, 100);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Caches the last request timestamp", function() {
                expect(errorResponse).to.be.undefined;
            });
        });

        context("[Failure] The Redis connector throws an error", function() {
            let errorResponse: any;
            before(async function() {
                createOrUpdateStub.rejects();
                try {
                    await LastRequestTimestampRedisAdapter.setByGuestId(guestId, 100);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Ignores the error", function() {
                expect(errorResponse).to.be.undefined;
            });
        });
    });

    describe("[Method] getLastRequestTimeByGuestId", function() {
        let getStub: SinonStub;
        let guestId: string;

        before(function() {
            getStub = sinon.stub(RedisConnector.prototype, "get");
            guestId = FieldsMockUtility.guestId();
        });

        after(function() {
            sinon.restore();
        });

        context("[Success] A guest ID is given", function() {
            let response: any;
            const timeValue = 100;
            before(async function() {
                getStub.resolves(timeValue);
                response = await LastRequestTimestampRedisAdapter.getByGuestId(guestId);
            });

            after(function() {
                sinon.reset();
            });

            it("Returns the last request timestamp", function() {
                expect(response).to.be.equal(timeValue);
            });
        });

        context("[Failure] The Redis connector throws an error", function() {
            let errorResponse: any;
            before(async function() {
                getStub.rejects();
                try {
                    await LastRequestTimestampRedisAdapter.getByGuestId(guestId);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Ignores the error", function() {
                expect(errorResponse).to.be.undefined;
            });
        });

        context("[Failure] The last request timestamp for the given guest ID is not cached", function() {
            let response: any;
            before(async function() {
                getStub.resolves(null);
                response = await LastRequestTimestampRedisAdapter.getByGuestId(guestId);
            });

            after(function() {
                sinon.reset();
            });

            it("Returns null", function() {
                expect(response).to.be.null;
            });
        });
    });
});
