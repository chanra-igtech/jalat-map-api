import { DynamicModule, Global, Module } from '@nestjs/common';

import { CommonEnv } from './config.dto';
import { CONFIG, ConfigService } from './config.service';

/**
 * The app's validated settings for every module: inject ConfigService, or the settings object
 * itself with @Inject(CONFIG). main.ts loads them (ConfigService.load) and passes them here.
 */
@Global()
@Module({})
export class ConfigModule {
  static forRoot(config: CommonEnv): DynamicModule {
    return {
      module: ConfigModule,
      providers: [{ provide: CONFIG, useValue: config }, ConfigService],
      exports: [CONFIG, ConfigService]
    };
  }
}
