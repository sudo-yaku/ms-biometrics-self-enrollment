import { ConnectorMockUtility } from "@udx-node/base-connector";
import { ErrorHandlingUtility } from "@udx-node/error-handling";
import { ExtractTemplateResponseModel, mockBase64String, NecDigitalPlatformConnector } from "@udx-node/nec-digital-platform-connector";
import { expect } from "chai";
import sinon, { SinonStub } from "sinon";
import { BiometricsSelfEnrollmentResortAreaCodeEnum } from "../../../enums/biometrics-self-enrollment-resort-area-code.enum";
import { mockExtractTemplateResponseModel } from "../../../test-utilities/mocks/extract-template-response.mock";
import { NecDigitalPlatformServiceAdapter } from "../nec-digital-platform.service.adapter";

const base64HighResPhoto = mockBase64String();
const resortAreaCode = BiometricsSelfEnrollmentResortAreaCodeEnum.UOR;

describe("[Service] NecDigitalPlatformServiceAdapter", function() {
    describe("[Method] extractTemplate", function() {
        let connectorStub: SinonStub;

        before(function() {
            connectorStub = sinon.stub(NecDigitalPlatformConnector.prototype, "extractTemplate");
        });

        after(function() {
            sinon.restore();
        });

        context("[Success] Extracts template from base64HighResPhoto", function() {
            let caughtError: any;
            let extractTemplate: ExtractTemplateResponseModel;
            let response: any;

            before(async function() {
                extractTemplate = mockExtractTemplateResponseModel();
                connectorStub.resolves(ConnectorMockUtility.connectorResponseModel({ data: extractTemplate }));

                try {
                    response = await NecDigitalPlatformServiceAdapter.extractTemplate(base64HighResPhoto, resortAreaCode);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Extracts template information without any error", function() {
                expect(response).to.equal(extractTemplate);
                expect(caughtError).to.be.undefined;
            });
        });

        context("[Failure] The NEC Digital Platform connector throws an error", function() {
            let caughtError: any;
            let response: any;

            before(async function() {
                connectorStub.rejects(new Error("Initially not a UdxError"));

                try {
                    response = await NecDigitalPlatformServiceAdapter.extractTemplate(base64HighResPhoto, resortAreaCode);
                } catch (error) {
                    caughtError = error;
                }
            });

            after(function() {
                sinon.reset();
            });

            it("Re-throws the error as UdxError", function() {
                expect(ErrorHandlingUtility.isUdxError(caughtError)).to.be.true;
            });
        });
    });
});
