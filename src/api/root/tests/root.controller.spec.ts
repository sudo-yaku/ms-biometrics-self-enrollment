import { expect } from "chai";
import sinon from "sinon";
import { env } from "../../../env";
import { RootController } from "../root.controller";

describe("[Controller] RootController", function() {
    describe("[GET] healthCheck /", function() {
        context("[Success] Basic conditions met", function() {
            // Setup Test Variables
            const rootController = new RootController();
            let response: any;

            before(function() {
                response = rootController.healthCheck();
            });

            it("should return api name", function() {
                expect(response.name).to.equal(env.apiName);
            });

            it("should return api version", function() {
                expect(response.version).to.equal(env.apiVersion);
            });

            it("should return deploy version", function() {
                expect(response.build).to.equal(env.deployVersion);
            });

            it("should return uptime", function() {
                expect(response.uptime).to.exist;
            });

            it("should return api correlationId", function() {
                expect(response.apiCorrelationId).to.exist;
            });
        });
    });

    describe("[GET] healthCheckLogs /logs", function() {
        context("[Success] Basic conditions met", function() {
            // Setup Test Variables
            const rootController = new RootController();
            let response: any;

            before(async function() {
                response = await rootController.healthCheckLogs();
            });

            after(function() {
                sinon.restore();
            });

            it("should return api correlationId when health checks pass", function() {
                expect(response.apiCorrelationId).to.exist;
                expect(response.dataHealth).to.be.true;
            });
        });
    });
});
