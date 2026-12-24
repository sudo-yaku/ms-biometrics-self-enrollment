import { createHmac } from "crypto";

export class CryptoUtility {
    /**
     * Generate an HMAC_sha256 from one or more strings.
     *
     * @param secret key shared by signer and validator
     * @param strings to generate the HMAC from
     * @returns the HMAC_sha256 of the provided strings
     */
    public static getHmac(secret: string, ...strings: string[]): string {
        const hmac = createHmac("sha256", secret);

        strings.forEach((str) => hmac.update(str));

        return hmac.digest("base64");
    }
}
