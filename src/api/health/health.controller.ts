import { Controller, Get, Header } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { HealthCheck } from '@nestjs/terminus';

import { RawResponse } from '../../common/envelope';
import { registry } from '../../common/observability';
import { HealthService } from './health.service';

/**
 * /health/live: the process is up (container health check; never fails because of a dependency).
 * /health:      readiness, every dependency probed (503 with details when one is down).
 * Not under /api, so the public edge does not route it.
 */
@ApiExcludeController()
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get('live')
  @RawResponse()
  live() {
    return this.health.live();
  }

  @Get()
  @RawResponse()
  @HealthCheck()
  ready() {
    return this.health.ready();
  }
}

/** Prometheus scrape endpoint. Not routed by the public edge (only /api/ is). */
@ApiExcludeController()
@Controller('metrics')
export class MetricsController {
  constructor(private readonly health: HealthService) {}

  @Get()
  @RawResponse()
  @Header('Content-Type', registry.contentType)
  metrics(): Promise<string> {
    return this.health.metrics();
  }
}
