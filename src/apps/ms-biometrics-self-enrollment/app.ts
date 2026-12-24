import "reflect-metadata";
import { UdxHttpError, WebErrorHandler } from "@udx-node/base-connector";
import { StatusCodesErrorHandler, UdxHttpBusinessError } from "@udx-node/base-server";
import { ErrorHandlerPriorityEnum, ErrorHandlingUtility } from "@udx-node/error-handling";
import { UdxValidationError, ValidationErrorHandler } from "@udx-node/validation-decorators";

import { logger } from "../../logger";
import { HttpServer } from "./http.server";

ErrorHandlingUtility.configureUtility(logger, {
    [ErrorHandlerPriorityEnum.LOW]: [
        [UdxHttpBusinessError, StatusCodesErrorHandler],
        [UdxHttpError, WebErrorHandler]
    ],
    [ErrorHandlerPriorityEnum.MEDIUM]: [
        [UdxValidationError, ValidationErrorHandler]
    ]
});

export const httpServer = new HttpServer();

httpServer.start();
