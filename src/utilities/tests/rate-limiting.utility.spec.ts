import { UdxHttpError, WebErrorHandler } from "@udx-node/base-connector";
import { StatusCodesErrorHandler, TooManyRequestsHttpBusinessError, UdxHttpBusinessError } from "@udx-node/base-server";
import { ErrorHandlerPriorityEnum, ErrorHandlingUtility } from "@udx-node/error-handling";
import { LoggerMockUtility } from "@udx-node/logger";
import { FieldsMockUtility } from "@udx-node/testing";
import { UdxValidationError, ValidationErrorHandler } from "@udx-node/validation-decorators";
import { expect } from "chai";
import sinon, { SinonStub } from "sinon";
import { LastRequestTimestampRedisAdapter } from "../../adapters/redis/last-request-timestamp.redis.adapter";
import { UdxErrorProblemEnum } from "../../enums/udx-error-problem.enum";
import { env } from "../../env";
import { RateLimitingUtility } from "../rate-limiting.utility";

const guestId = FieldsMockUtility.guestId();

ErrorHandlingUtility.configureUtility(LoggerMockUtility.logger(), {
    [ErrorHandlerPriorityEnum.LOW]: [
        [UdxHttpBusinessError, StatusCodesErrorHandler],
        [UdxHttpError, WebErrorHandler]
    ],
    [ErrorHandlerPriorityEnum.MEDIUM]: [
        [UdxValidationError, ValidationErrorHandler]
    ]
});

describe("[Service] RateLimitingUtility", function() {
    describe("[Method] rateLimitLastRequest", function() {
        let getByGuestIdStub: SinonStub;
        let setByGuestIdStub: SinonStub;
        let caughtError: any;

        before(function() {
            getByGuestIdStub = sinon.stub(LastRequestTimestampRedisAdapter, "getByGuestId");
            setByGuestIdStub = sinon.stub(LastRequestTimestampRedisAdapter, "setByGuestId");
        });

        after(function() {
            sinon.restore();
        });

        context("[Success] No previous request timestamp cached", function() {
            before(async function() {
                getByGuestIdStub.resolves(null);
                setByGuestIdStub.resolves();

                try {
                    await RateLimitingUtility.rateLimitLastRequest(guestId);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("does not error", function() {
                expect(caughtError).to.be.undefined;
            });

            it("reads from cache", function() {
                expect(getByGuestIdStub.called).to.be.true;
            });

            it("writes to cache", function() {
                expect(setByGuestIdStub.called).to.be.true;
            });
        });

        context("[Success] Previous request timestamp cached, next request is OK (beyond limit threshold)", function() {
            before(async function() {
                getByGuestIdStub.resolves(Date.now() - (env.rateLimit.lastRequestThresholdMs + 1000));
                setByGuestIdStub.resolves();

                try {
                    await RateLimitingUtility.rateLimitLastRequest(guestId);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("does not error", function() {
                expect(caughtError).to.be.undefined;
            });

            it("reads from cache", function() {
                expect(getByGuestIdStub.called).to.be.true;
            });

            it("writes to cache", function() {
                expect(setByGuestIdStub.called).to.be.true;
            });
        });

        context("[Failure] Previous request timestamp cached, next request is NOT OK (within limit threshold)", function() {
            before(async function() {
                getByGuestIdStub.resolves(Date.now() - (env.rateLimit.lastRequestThresholdMs - 1000));
                setByGuestIdStub.resolves();

                try {
                    await RateLimitingUtility.rateLimitLastRequest(guestId);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("does error", function() {
                expect(caughtError).to.be.an.instanceOf(TooManyRequestsHttpBusinessError);
                expect(caughtError.problem).to.equal(UdxErrorProblemEnum.TOO_MANY_REQUESTS);
            });

            it("reads from cache", function() {
                expect(getByGuestIdStub.called).to.be.true;
            });

            it("does not write to cache", function() {
                expect(setByGuestIdStub.called).to.be.false;
            });
        });
    });
});
