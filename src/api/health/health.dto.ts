/** A named dependency probe: resolves (optionally with details) when up, throws when down. */
export interface Probe {
  key: string;
  check: () => Promise<Record<string, unknown> | void>;
}

/** GET /health/live */
export class LiveStatusDto {
  status: 'ok';
}
