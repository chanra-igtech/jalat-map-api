import { SetMetadata } from '@nestjs/common';

export const RAW = 'jalat:raw-response';
/** Opt out of the envelope (health checks, Prometheus metrics). */
export const RawResponse = () => SetMetadata(RAW, true);
