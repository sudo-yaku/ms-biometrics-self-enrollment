import { Logger } from "@udx-node/logger";
import { env } from "./env";

export const logger = new Logger(env.logOptions);
