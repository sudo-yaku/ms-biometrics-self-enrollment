import { createHmac } from "crypto";
import { expect } from "chai";
import { Chance } from "chance";
import { CryptoUtility } from "../crypto.utility";

const chance = new Chance();

describe("[Service] CryptoUtility", function() {
    describe("[Method] getHmac", function() {
        context("[Success] A secret and input strings are given", function() {
            let hmacSecret: string;
            let response: string;
            let hmac: string;

            before(function() {
                hmacSecret = chance.string();
                response = CryptoUtility.getHmac(hmacSecret, "Text one", "Text two");
                hmac = createHmac("sha256", hmacSecret).update("Text one").update("Text two").digest("base64");
            });

            it("Generates HMAC sha256", function() {
                expect(response).to.equal(hmac);
            });
        });
    });
});
