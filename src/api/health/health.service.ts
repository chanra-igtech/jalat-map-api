import { Inject, Injectable } from '@nestjs/common';
import { HealthCheckService, HealthIndicatorService } from '@nestjs/terminus';

import { registry } from '../../common/observability';
import { LiveStatusDto, Probe } from './health.dto';

/** The dependency probes of this app (gateway or admin), given to HealthModule.register(). */
export const HEALTH_PROBES = Symbol('HEALTH_PROBES');

const PROBE_TIMEOUT_MS = 3000;

const withTimeout = <T>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`no answer in ${ms} ms`)), ms))]);

@Injectable()
export class HealthService {
  constructor(
    private readonly health: HealthCheckService,
    private readonly indicators: HealthIndicatorService,
    @Inject(HEALTH_PROBES) private readonly probes: Probe[]
  ) {}

  /** The process is up. Never fails because of a dependency. */
  live(): LiveStatusDto {
    return { status: 'ok' };
  }

  /** Every dependency probed; Terminus answers 503 with details when one is down. */
  ready() {
    return this.health.check(
      this.probes.map(p => async () => {
        const session = this.indicators.check(p.key);
        try {
          const details = await withTimeout(p.check(), PROBE_TIMEOUT_MS);
          return session.up(details ?? {});
        } catch (e) {
          return session.down({ message: (e as Error).message });
        }
      })
    );
  }

  /** Prometheus text format. */
  metrics(): Promise<string> {
    return registry.metrics();
  }
}
