import { Exclude, Expose } from "class-transformer";

@Exclude()
export class AmqpHeadersMessageModel {
    @Expose()
    public producer_correlation_id?: string;
}
