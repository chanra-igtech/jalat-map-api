import { ResponseMeta } from '../types/envelope';

/** A handler result with response metadata. Plain return values become `data` with no extra meta. */
export class ApiResult<T> {
  constructor(
    readonly data: T,
    readonly meta: ResponseMeta = {}
  ) {}
}
