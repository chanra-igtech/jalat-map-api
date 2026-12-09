import { DynamicModule, Module, ModuleMetadata } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';

import { Probe } from './health.dto';
import { HealthController, MetricsController } from './health.controller';
import { HEALTH_PROBES, HealthService } from './health.service';

export interface HealthProbesOptions {
  /** Modules whose exports the probes need (e.g. GeocodingModule for the engine adapter). */
  imports?: ModuleMetadata['imports'];
  inject?: unknown[];
  useFactory: (...deps: any[]) => Probe[];
}

/** /health, /health/live and /metrics, with the dependency probes of the app that registers it. */
@Module({})
export class HealthModule {
  static register(probes: HealthProbesOptions): DynamicModule {
    return {
      module: HealthModule,
      imports: [TerminusModule.forRoot({ logger: false }), ...(probes.imports ?? [])],
      controllers: [HealthController, MetricsController],
      providers: [
        HealthService,
        { provide: HEALTH_PROBES, inject: (probes.inject ?? []) as never[], useFactory: probes.useFactory }
      ]
    };
  }
}
