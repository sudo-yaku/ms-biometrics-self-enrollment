import { GetObjectCommandOutput } from "@aws-sdk/client-s3";
import { AwsS3Connector } from "@udx-node/aws-s3-connector";
import { ErrorHandlingUtility } from "@udx-node/error-handling";
import { env } from "../../env";
import { logger } from "../../logger";

export class ImageS3Adapter {
    private static readonly BUCKET_HIGH_RES = env.awsS3.bucketName.profileHighRes;

    private static readonly connectors = {
        [ImageS3Adapter.BUCKET_HIGH_RES]: new AwsS3Connector({
            ...env.awsS3,
            bucket: ImageS3Adapter.BUCKET_HIGH_RES,
            logger
        })
    };

    /**
     * Upload a high quality image to S3 bucket
     *
     * @param base64Image Base64 string of an image
     * @param key S3 object URI to use
     * @returns void
     */
    public static async uploadHighResImage(base64Image: string, key: string): Promise<void> {
        const operationId = "ImageS3Adapter.uploadHighResImage";
        logger.info(`${operationId}: Entered`, { key }, operationId);

        const buffer: Buffer = Buffer.from(base64Image, "base64");

        try {
            await this.connectors[ImageS3Adapter.BUCKET_HIGH_RES].uploadBinary(key, buffer);
        } catch (error) {
            throw ErrorHandlingUtility.logUdxError(error, "AWS S3 adapter upload image failed.", operationId);
        }
    }

    /**
     * Retrieves the file contents from an S3 bucket as a base64 string.
     * Instead of parameterizing the "base64" encoding argument, we want it hard-coded and well documented that
     * even if the file was originally uploaded as a Buffer from a literal base64 string, in those cases when
     * buffering, we submit the 2nd argument to Buffer.from as "base64" encoding, meaning Buffer.from will decode
     * the base64 string and generate a buffer of the actual bytecode of the decoded base64. As such, invoking
     * transformToString on the downloaded buffer without an encoding argument will return an unencoded string
     * rendering of the original data. In the case of an image, it will return unicodes of each byte.
     *
     * @param bucket Name of bucket where file is saved
     * @param key Key of file to retrieve
     * @returns S3 contents as string
     */
    public static async retrieveFileAsBase64String(bucket: string, key: string): Promise<string> {
        const operationId = "ImageS3Adapter.retrieveFileAsBase64String";
        logger.info(`${operationId}: Entered`, { bucket, key }, operationId);

        try {
            const objectOutput: GetObjectCommandOutput = await this.connectors[bucket].retrieveFile(key);
            const fileAsString = await objectOutput.Body?.transformToString("base64") ?? "";
            return fileAsString;
        } catch (error) {
            throw ErrorHandlingUtility.logUdxError(error, "AWS S3 adapter failed to retrieve the file", operationId);
        }
    }
}
