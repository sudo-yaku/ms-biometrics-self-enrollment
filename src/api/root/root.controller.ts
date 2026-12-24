import { ConnectorHealthCheckUtility } from "@udx-node/base-connector";
import { cpu, mem } from "node-os-utils";
import { Get, JsonController } from "routing-controllers";
import { env } from "../../env";
import { logger } from "../../logger";

/**
 * Controller class for handling health check request
 */
@JsonController()
export class RootController {
    public startTime: [number, number] = process.hrtime();

    /**
     * Returns service metrics
     *
     * @returns the service metrics
     */
    @Get("/")
    public healthCheck(): any {
        const endTime = process.hrtime(this.startTime);
        const uptime = (endTime[0] * 1000) + (endTime[1] / 1000000);

        return {
            name: env.apiName,
            version: env.apiVersion,
            build: env.deployVersion,
            apiCorrelationId: env.apiCorrelationId,
            uptime
        };
    }

    /**
     * Submits health check logs to elastic
     *
     * @returns the API Correlation Id
     */
    @Get("/logs")
    public async healthCheckLogs(): Promise<any> {
        const operationId = "RootController.healthCheckLogs";
        const cpuUsage = await cpu.usage();
        const memory = await mem.info();
        const endTime = process.hrtime(this.startTime);
        const uptime = (endTime[0] * 1000) + (endTime[1] / 1000000);

        const dbHealth = { overallHealthy: true };

        const serviceConnectorsHealth = await ConnectorHealthCheckUtility.check({
        }, env.apiCorrelationId);

        logger.info("Service Health Check", {
            name: env.apiName,
            version: env.apiVersion,
            build: env.deployVersion,
            uptime,
            cpuUsage,
            memory,
            configuration: { ...env },
            dbHealth,
            serviceConnectorsHealth
        }, operationId, env.apiCorrelationId);

        return {
            externalConnectionHealth: serviceConnectorsHealth.overallHealthy,
            dataHealth: dbHealth.overallHealthy,
            apiCorrelationId: env.apiCorrelationId
        };
    }

}
