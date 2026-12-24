import { GetObjectCommandOutput } from "@aws-sdk/client-s3";
import { AwsS3Connector } from "@udx-node/aws-s3-connector";
import { UdxHttpError, WebErrorHandler } from "@udx-node/base-connector";
import { ErrorHandlerPriorityEnum, ErrorHandlingUtility } from "@udx-node/error-handling";
import { LoggerMockUtility } from "@udx-node/logger";
import { mockBase64String } from "@udx-node/nec-digital-platform-connector";
import { expect } from "chai";
import Chance from "chance";
import sharp from "sharp";
import sinon, { SinonStub } from "sinon";
import { env } from "../../../env";
import { mockActualBase64Image } from "../../../test-utilities/mocks/image.mock";
import { ImageS3Adapter } from "../image.s3.adapter";

ErrorHandlingUtility.configureUtility(LoggerMockUtility.logger(), {
    [ErrorHandlerPriorityEnum.LOW]: [
        [UdxHttpError, WebErrorHandler]
    ]
});

const fullResolutionWidth = 140;
const chance = new Chance();

describe("[Adapter] ImageS3Adapter", function() {
    let base64HighResPhoto: string;

    before(async function() {
        base64HighResPhoto = await mockActualBase64Image(fullResolutionWidth);
    });

    describe("[Method] uploadHighResImage", function() {
        context("[Success] Image uploaded without being resized", function() {
            let key: string;
            let connectorStub: SinonStub;
            let highResBuffer: Buffer;
            let errorResponse: any;

            before(async function() {
                key = chance.url({ path: "images" });
                connectorStub = sinon.stub(AwsS3Connector.prototype, "uploadBinary").resolves();

                try {
                    await ImageS3Adapter.uploadHighResImage(base64HighResPhoto, key);
                    highResBuffer = connectorStub.getCall(0).args[1];
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.restore();
            });

            it("accepts a full resolution image", async function() {
                const highResMetadata = await sharp(highResBuffer).metadata();
                expect(highResMetadata.format).to.equal("jpeg");
                expect(highResMetadata.width).to.equal(fullResolutionWidth);
            });

            it("calls connector to upload image", function() {
                expect(errorResponse).to.not.exist;
                expect(connectorStub.callCount).to.equal(1);
            });
        });

        context("[Failure] Connector throws error", function() {
            let key: string;
            let errorResponse: any;

            before(async function() {
                key = chance.url({ path: "images" });
                sinon.stub(sharp.prototype, "toBuffer").resolves({ data: Buffer.from("sample") });
                sinon.stub(AwsS3Connector.prototype, "uploadBinary").throws();

                try {
                    await ImageS3Adapter.uploadHighResImage(base64HighResPhoto, key);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.restore();
            });

            it("catches any error", function() {
                expect(errorResponse).to.exist;
            });
        });
    });

    describe("[Method] retrieveFileAsBase64String", function() {
        context("[Success] Retrieves uploaded image as base64 string", function() {
            let bucket: string;
            let key: string;
            let connectorStub: SinonStub;
            let base64Image: string;
            let errorResponse: any;

            before(async function() {
                bucket = env.awsS3.bucketName.profileHighRes;
                key = chance.string();
                connectorStub = sinon.stub(AwsS3Connector.prototype, "retrieveFile").resolves({
                    Body: {
                        transformToString: () => Promise.resolve(mockBase64String())
                    }
                } as GetObjectCommandOutput);

                try {
                    base64Image = await ImageS3Adapter.retrieveFileAsBase64String(bucket, key);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.restore();
            });

            it("calls connector to retrieve file", function() {
                expect(errorResponse).to.not.exist;
                expect(connectorStub.callCount).to.equal(1);
            });

            it("retrieves file contents as a string", function() {
                expect(base64Image).to.be.a("string");
            });
        });

        context("[Success] Body is empty", function() {
            let bucket: string;
            let key: string;
            let connectorStub: SinonStub;
            let base64Image: string;
            let errorResponse: any;

            before(async function() {
                bucket = env.awsS3.bucketName.profileHighRes;
                key = chance.string();
                connectorStub = sinon.stub(AwsS3Connector.prototype, "retrieveFile").resolves({} as GetObjectCommandOutput);

                try {
                    base64Image = await ImageS3Adapter.retrieveFileAsBase64String(bucket, key);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.restore();
            });

            it("should call connector to upload image", function() {
                expect(errorResponse).to.not.exist;
                expect(connectorStub.callCount).to.equal(1);
            });

            it("retrieves file contents as an empty string", function() {
                expect(base64Image).to.be.a("string");
                expect(base64Image).to.be.empty;
            });
        });

        context("[Failure] An error has occurred", function() {
            let bucket: string;
            let key: string;
            let errorResponse: any;

            before(async function() {
                bucket = env.awsS3.bucketName.profileHighRes;
                key = chance.string();
                sinon.stub(AwsS3Connector.prototype, "retrieveFile").throws();

                try {
                    await ImageS3Adapter.retrieveFileAsBase64String(bucket, key);
                } catch (error) {
                    errorResponse = error;
                }
            });

            after(function() {
                sinon.restore();
            });

            it("catches any error", function() {
                expect(errorResponse).to.exist;
            });
        });
    });
});
