import { NotFoundHttpBusinessError } from "@udx-node/base-server";
import { ResortAreaUtility } from "@udx-node/resort-area-code";
import type { NextFunction, Request, Response } from "express";
import { ExpressMiddlewareInterface } from "routing-controllers";
import { BiometricsSelfEnrollmentResortAreaCodeEnum } from "../enums/biometrics-self-enrollment-resort-area-code.enum";

export class ResortAreaCodeMiddleware implements ExpressMiddlewareInterface {
    /**
     * Ensures request is for valid resort
     *
     * @param req Express request object
     * @param res Express response object
     * @param next Next Function
     */
    public use(req: Request, res: Response, next: NextFunction): void {
        const resortAreaCodeIsApplicable = ResortAreaUtility.validateRequest<BiometricsSelfEnrollmentResortAreaCodeEnum>(
            BiometricsSelfEnrollmentResortAreaCodeEnum,
            req.originalUrl,
            req.headers
        );

        if (resortAreaCodeIsApplicable) {
            next();
        } else {
            const applicableResortAreaCodes = Object.values(BiometricsSelfEnrollmentResortAreaCodeEnum);
            /* istanbul ignore next */
            const applicableResortAreaCodesList = applicableResortAreaCodes.length === 2
                ? applicableResortAreaCodes.join(" and ")
                : applicableResortAreaCodes.join(", ").replace(/(.*), /, "$1, and ");

            /* istanbul ignore next */
            const detailPrefix = applicableResortAreaCodes.length > 1
                ? "The applicable resort area codes are"
                : "The only applicable resort area code is";
            throw new NotFoundHttpBusinessError({
                title: "Resort area code not found",
                detail: `${detailPrefix} ${applicableResortAreaCodesList}`
            });
        }
    }
}
