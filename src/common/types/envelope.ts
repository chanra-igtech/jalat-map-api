export interface ResponseMeta {
  requestId?: string;
  /** Dataset version (OSM snapshot) the answer was computed on. */
  datasetVersion?: string;
  /** true when the answer came from the Redis cache. */
  cached?: boolean;
  warnings?: string[];
  [key: string]: unknown;
}

export interface Envelope<T> {
  statusCode: number;
  message: string;
  data: T;
  meta: ResponseMeta;
}
