import { UdxHttpError, WebErrorHandler } from "@udx-node/base-connector";
import { StatusCodesErrorHandler, UdxHttpBusinessError } from "@udx-node/base-server";
import { ErrorHandlerPriorityEnum, ErrorHandlingUtility } from "@udx-node/error-handling";
import { RedisErrorHandler, UdxRedisError } from "@udx-node/redis-connector";
import { UdxValidationError, ValidationErrorHandler } from "@udx-node/validation-decorators";
import "reflect-metadata";
import { SelfEnrollmentAmqpConsumer } from "../../consumers/amqp/self-enrollment.amqp.consumer";
import { logger } from "../../logger";
import { HttpServer } from "./http.server";

ErrorHandlingUtility.configureUtility(logger, {
    [ErrorHandlerPriorityEnum.LOW]: [
        [UdxHttpBusinessError, StatusCodesErrorHandler],
        [UdxHttpError, WebErrorHandler]
    ],
    [ErrorHandlerPriorityEnum.MEDIUM]: [
        [UdxValidationError, ValidationErrorHandler],
        [UdxRedisError, RedisErrorHandler]
    ]
});

export const httpServer = new HttpServer();
export const selfEnrollmentAmqpConsumer = new SelfEnrollmentAmqpConsumer();

httpServer.start();
void selfEnrollmentAmqpConsumer.start();
