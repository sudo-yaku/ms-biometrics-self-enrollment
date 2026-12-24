import { StatusCodesErrorHandler, StructureValidationHttpBusinessError } from "@udx-node/base-server";
import { ErrorHandlerPriorityEnum, ErrorHandlingUtility } from "@udx-node/error-handling";
import { LoggerMockUtility } from "@udx-node/logger";
import { FieldsMockUtility } from "@udx-node/testing";
import { expect } from "chai";
import { DateTime, Duration } from "luxon";
import sinon, { SinonSpy, SinonStub } from "sinon";
import { env } from "../../env";
import { InvalidSignatureError } from "../../errors/invalid-signature.error";
import { SignatureExpiredError } from "../../errors/signature-expired.error";
import { CryptoUtility } from "../crypto.utility";
import { SignatureValidationUtility } from "../signature-validation.utility";

ErrorHandlingUtility.configureUtility(LoggerMockUtility.logger(), {
    [ErrorHandlerPriorityEnum.LOW]: [
        [InvalidSignatureError, StatusCodesErrorHandler],
        [SignatureExpiredError, StatusCodesErrorHandler]
    ]
});

const guestId = FieldsMockUtility.guestId();
const outsideTimestampAgeRangeMilliseconds = env.signatureValidation.maximumTimestampAgeInMilliseconds * 2;
const withinTimestampAgeRangeMilliseconds = env.signatureValidation.maximumTimestampAgeInMilliseconds / 2;
const now = DateTime.now();
const timestampInNonIsoFormat = now.toHTTP();
const timestampWithinAgeRange = now.minus({ milliseconds: withinTimestampAgeRangeMilliseconds }).toISO();
const timestampOutsideAgeRange = now.minus({ milliseconds: outsideTimestampAgeRangeMilliseconds }).toISO();
const fakeSecret = "fake";
const validSignatureInput = guestId + timestampWithinAgeRange;
const validSignature = CryptoUtility.getHmac(fakeSecret, validSignatureInput);
const invalidSignature = "invalid";

describe("[Service] SignatureValidationUtility", function() {
    let useSignatureValidationFeatureFlagStub: SinonStub;
    let dateTimeDiffNowStub: SinonStub;
    let getHmacSpy: SinonSpy;

    before(function() {
        useSignatureValidationFeatureFlagStub = sinon.stub(env.featureFlag, "useSignatureValidation");
        sinon.stub(env.signatureValidation, "hmacSecret").value(fakeSecret);
        dateTimeDiffNowStub = sinon.stub(DateTime.prototype, "diffNow");
        getHmacSpy = sinon.spy(CryptoUtility, "getHmac");
    });

    after(function() {
        sinon.restore();
    });

    describe("[Method] validateAuthenticityAndAge", function() {
        context("[Success] Signature validation is disabled", function() {
            let caughtError: any;

            before(function() {
                useSignatureValidationFeatureFlagStub.value(false);

                try {
                    SignatureValidationUtility.validateAuthenticityAndAge(guestId, timestampInNonIsoFormat, validSignature);
                } catch (error) {
                    caughtError = error;
                }
            });

            it("Skips signature validation", function() {
                expect(getHmacSpy.called).to.be.false;
                expect(caughtError).to.be.undefined;
            });
        });

        context("[Failure] Timestamp is not a valid date-time in ISO format", function() {
            let caughtError: any;

            before(function() {
                useSignatureValidationFeatureFlagStub.value(true);
                dateTimeDiffNowStub.returns(Duration.fromMillis(outsideTimestampAgeRangeMilliseconds));

                try {
                    SignatureValidationUtility.validateAuthenticityAndAge(guestId, timestampInNonIsoFormat, validSignature);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws 400 StructureValidationHttpBusinessError", function() {
                expect(caughtError).to.be.instanceOf(StructureValidationHttpBusinessError);
                expect(caughtError.validationErrorOptions[0].field).to.equal("timestamp");
            });
        });

        context("[Failure] Timestamp is not recent enough", function() {
            let caughtError: any;

            before(function() {
                useSignatureValidationFeatureFlagStub.value(true);
                dateTimeDiffNowStub.returns(Duration.fromMillis(outsideTimestampAgeRangeMilliseconds));

                try {
                    SignatureValidationUtility.validateAuthenticityAndAge(guestId, timestampOutsideAgeRange, validSignature);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws 422 SignatureExpiredError", function() {
                expect(caughtError).to.be.instanceOf(SignatureExpiredError);
            });
        });

        context("[Success] Timestamp is recent enough", function() {
            let caughtError: any;

            before(function() {
                useSignatureValidationFeatureFlagStub.value(true);
                dateTimeDiffNowStub.returns(Duration.fromMillis(withinTimestampAgeRangeMilliseconds));

                try {
                    SignatureValidationUtility.validateAuthenticityAndAge(guestId, timestampWithinAgeRange, validSignature);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Confirms the authenticity of the signature", function() {
                expect(getHmacSpy.callCount).to.equal(1);
                expect(caughtError).to.be.undefined;
            });
        });

        context("[Success] Timestamp is recent enough but the signature is invalid", function() {
            let caughtError: any;

            before(function() {
                useSignatureValidationFeatureFlagStub.value(true);
                dateTimeDiffNowStub.returns(Duration.fromMillis(withinTimestampAgeRangeMilliseconds));

                try {
                    SignatureValidationUtility.validateAuthenticityAndAge(guestId, timestampWithinAgeRange, invalidSignature);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Throws 422 InvalidSignatureError", function() {
                expect(getHmacSpy.args[0][0]).to.equal(fakeSecret);
                expect(getHmacSpy.args[0][1]).to.equal(validSignatureInput);
                expect(caughtError).to.be.an.instanceOf(InvalidSignatureError);
            });
        });
    });
});
