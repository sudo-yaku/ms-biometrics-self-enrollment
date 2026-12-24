import { BaseServer, ErrorHandlingMiddleware, ExpressFinalMiddleware } from "@udx-node/base-server";
import { ErrorHandlingUtility } from "@udx-node/error-handling";
import { useExpressServer } from "routing-controllers";
import { BiometricsAmqpAdapter } from "../../adapters/amqp/biometrics.amqp.adapter";
import { BiometricSelfEnrollmentProfileOperationsController } from "../../api/biometric-self-enrollment-profile-operations/biometric-self-enrollment-profile-operations.controller";
import { RootController } from "../../api/root/root.controller";
import { env } from "../../env";
import { logger } from "../../logger";

export class HttpServer extends BaseServer {
    public constructor() {
        super(env, logger);

        const operationId = "HttpServer.constructor";

        BiometricsAmqpAdapter.connect().then(/* istanbul ignore next */ () => {
            logger.info("AMQP Producer connected.", { config: env.amqp.biometrics }, operationId);
        }).catch((error) => {
            ErrorHandlingUtility.logUdxError(error, "AMQP Producer failed to connect", operationId);
        });

        useExpressServer(this.app, {
            cors: env.devEnvironments.includes(env.environment),
            validation: { ...env.validationOptions },
            controllers: [
                RootController,
                BiometricSelfEnrollmentProfileOperationsController
            ],
            middlewares: [ExpressFinalMiddleware, ErrorHandlingMiddleware],
            defaultErrorHandler: false
        });
    }
}
