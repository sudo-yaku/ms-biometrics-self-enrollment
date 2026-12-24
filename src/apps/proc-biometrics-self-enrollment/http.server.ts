import {
    BaseServer,
    ErrorHandlingMiddleware,
    ExpressFinalMiddleware
} from "@udx-node/base-server";
import { useExpressServer } from "routing-controllers";
import { RootController } from "../../api/root/root.controller";
import { env } from "../../env";
import { logger } from "../../logger";

/**
 * HTTP Server Class
 */
export class HttpServer extends BaseServer {

    public constructor() {
        super(env, logger);

        useExpressServer(this.app, {
            cors: env.devEnvironments.includes(env.environment),
            validation: { ...env.validationOptions },
            controllers: [
                RootController
            ],
            middlewares: [ExpressFinalMiddleware, ErrorHandlingMiddleware],
            defaultErrorHandler: false
        });
    }
}
