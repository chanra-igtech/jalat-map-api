import { Counter, Histogram, Registry, collectDefaultMetrics } from 'prom-client';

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
