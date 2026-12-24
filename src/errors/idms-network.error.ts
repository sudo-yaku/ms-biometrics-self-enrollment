import { DownstreamEventingError } from "@udx-node/base-eventing";
import { ErrorDetailsConfig } from "@udx-node/error-handling";

export class IDMSNetworkError extends DownstreamEventingError {
    /**
     * Creates an error indicating there is a networking issue with NEC IDMS.
     * This will cause the processor to pause entirely while retrying.
     *
     * @param details the error details
     * @param error optional error to nest
     */
    public constructor(details: ErrorDetailsConfig, error?: unknown) {
        super(details, error);
    }
}
