import { UdxHttpError, WebErrorHandler } from "@udx-node/base-connector";
import { UnknownHttpBusinessError } from "@udx-node/base-server";
import { ErrorHandlerPriorityEnum, ErrorHandlingUtility } from "@udx-node/error-handling";
import { LoggerMockUtility } from "@udx-node/logger";
import { mockNecDigitalPlatformTokenModel, NecDigitalPlatformTokenModel } from "@udx-node/nec-digital-platform-connector";
import { NotFoundRedisError, RedisConnector } from "@udx-node/redis-connector";
import { expect } from "chai";
import sinon, { SinonStub } from "sinon";
import { BiometricsSelfEnrollmentResortAreaCodeEnum } from "../../../enums/biometrics-self-enrollment-resort-area-code.enum";
import { NecDigitalPlatformTokenRedisAdapter } from "../nec-digital-platform-token.redis.adapter";

ErrorHandlingUtility.configureUtility(LoggerMockUtility.logger(), {
    [ErrorHandlerPriorityEnum.LOW]: [
        [UdxHttpError, WebErrorHandler]
    ]
});

const resortAreaCode = BiometricsSelfEnrollmentResortAreaCodeEnum.UOR;

describe("[Adapter] NecDigitalPlatformTokenRedisAdapter", function() {
    let logUdxErrorStub: SinonStub;

    describe("[Method] getToken", function() {
        let getStub: SinonStub;

        before(function() {
            getStub = sinon.stub(RedisConnector.prototype, "get");
            logUdxErrorStub = sinon.stub(ErrorHandlingUtility, "logUdxError");
        });

        after(function() {
            sinon.restore();
        });

        context("[Success] There is a cached token", function() {
            let response: any;
            let token: NecDigitalPlatformTokenModel;

            before(async function() {
                token = mockNecDigitalPlatformTokenModel();
                getStub.resolves(token);

                response = await NecDigitalPlatformTokenRedisAdapter.getToken(resortAreaCode);
            });

            after(function() {
                sinon.reset();
            });

            it("Returns the token", function() {
                expect(getStub.called).to.be.true;
                expect(response).to.deep.equal(token);
            });
        });

        context("[Success] There is no cached token", function() {
            let response: any;
            let caughtAdapterError: any;

            before(async function() {
                getStub.rejects(new NotFoundRedisError("Token not found in cache", "nec-token"));

                try {
                    response = await NecDigitalPlatformTokenRedisAdapter.getToken(resortAreaCode);
                } catch (error) {
                    caughtAdapterError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Ignores the NotFoundRedisError", async function() {
                let caughtStubbedError: any;

                try {
                    await getStub.returnValues[0];
                } catch (error) {
                    caughtStubbedError = error;
                }

                expect(caughtStubbedError).to.be.instanceOf(NotFoundRedisError);
                expect(caughtAdapterError).to.be.undefined;
            });

            it("Returns null", function() {
                expect(response).to.be.null;
            });
        });

        context("[Success] The Redis connector throws an unexpected error", function() {
            let response: any;
            let caughtAdapterError: any;

            before(async function() {
                getStub.rejects(new UnknownHttpBusinessError({}));

                try {
                    response = await NecDigitalPlatformTokenRedisAdapter.getToken(resortAreaCode);
                } catch (error) {
                    caughtAdapterError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Ignores the error", async function() {
                let caughtStubbedError: any;

                try {
                    await getStub.returnValues[0];
                } catch (error) {
                    caughtStubbedError = error;
                }

                expect(caughtStubbedError).to.be.instanceOf(UnknownHttpBusinessError);
                expect(caughtAdapterError).to.be.undefined;
            });

            it("Returns null", function() {
                expect(response).to.be.null;
            });
        });
    });

    describe("[Method] saveToken", function() {
        let createOrUpdateStub: SinonStub;

        before(function() {
            createOrUpdateStub = sinon.stub(RedisConnector.prototype, "createOrUpdate");
        });

        after(function() {
            sinon.restore();
        });

        context("[Success] A token is given", function() {
            let caughtError: any;
            let token: NecDigitalPlatformTokenModel;

            before(async function() {
                token = mockNecDigitalPlatformTokenModel();
                createOrUpdateStub.resolves();

                try {
                    await NecDigitalPlatformTokenRedisAdapter.saveToken(resortAreaCode, token);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Caches the token", function() {
                expect(createOrUpdateStub.called).to.be.true;
                expect(caughtError).to.be.undefined;
            });
        });

        context("[Success] The Redis connector throws an error", function() {
            let caughtAdapterError: any;
            let token: NecDigitalPlatformTokenModel;

            before(async function() {
                token = mockNecDigitalPlatformTokenModel();
                createOrUpdateStub.rejects(new UnknownHttpBusinessError({}));

                try {
                    await NecDigitalPlatformTokenRedisAdapter.saveToken(resortAreaCode, token);
                } catch (error) {
                    caughtAdapterError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Ignores the error", async function() {
                let caughtStubbedError: any;

                try {
                    await createOrUpdateStub.returnValues[0];
                } catch (error) {
                    caughtStubbedError = error;
                }

                expect(caughtStubbedError).to.be.instanceOf(UnknownHttpBusinessError);
                expect(caughtAdapterError).to.be.undefined;
            });
        });
    });
});
