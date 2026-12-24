import sharp from "sharp";

export async function mockActualBase64Image(width?: number, height?: number): Promise<string> {
    const imgBuffer = await sharp({
        create: {
            width: width ?? 140,
            height: height ?? 112,
            channels: 3,
            noise: {
                type: "gaussian",
                mean: 128,
                sigma: 30
            },
            background: { r: 255, g: 255, b: 255 }
        }
    }).jpeg().toBuffer();
    return imgBuffer.toString("base64");
}
