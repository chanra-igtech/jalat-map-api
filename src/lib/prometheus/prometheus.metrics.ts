import { Counter, Gauge, Histogram, Registry, collectDefaultMetrics } from 'prom-client';

/** Prometheus metrics of the process, served at /metrics. */
export const registry = new Registry();
collectDefaultMetrics({ register: registry });

export const httpDuration = new Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP requests handled, by route template and status',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [registry]
});

export const upstreamDuration = new Histogram({
  name: 'upstream_request_duration_seconds',
  help: 'Calls to the map engines, by engine and outcome (ok, http_4xx, http_5xx, timeout, error, open)',
  labelNames: ['upstream', 'outcome'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 20],
  registers: [registry]
});

export const cacheRequests = new Counter({
  name: 'cache_requests_total',
  help: 'Response cache lookups, by cache and result (hit, miss, error)',
  labelNames: ['cache', 'result'],
  registers: [registry]
});

/** Common places sync (admin service only). */
export const commonPlacesSync = {
  enabled: new Gauge({ name: 'common_places_sync_enabled', help: '1 when USER_DB_URL is configured', registers: [registry] }),
  lastRun: new Gauge({
    name: 'common_places_sync_last_run_timestamp_seconds',
    help: 'End of the latest sync run, by status (ok, failed, refused)',
    labelNames: ['status'],
    registers: [registry]
  }),
  places: new Gauge({ name: 'common_places', help: 'Common places stored after the latest successful sync', registers: [registry] }),
  skipped: new Gauge({
    name: 'common_places_skipped',
    help: 'Rows of the latest successful sync left out, by reason',
    labelNames: ['reason'],
    registers: [registry]
  })
};
