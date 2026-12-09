import { DynamicModule, Global, Module } from '@nestjs/common';
import { ConfigModule as _ConfigModule } from '@nestjs/config';

import { ConfigDto } from './config.dto';
import { CONFIG, ConfigService } from './config.service';

/**
 * The app's validated settings for every module: inject ConfigService, or the settings object
 * itself with @Inject(CONFIG). For local runs, `.env` in the working directory is loaded into
 * process.env when this file is imported (values already set win); containers have no .env.
 */
@Global()
@Module({
  imports: [_ConfigModule.forRoot({})],
  providers: [ConfigService],
  exports: [ConfigService]
})
export class ConfigModule {
  /** `cls`: GatewayConfigDto or AdminConfigDto. */
  static forRoot(cls: new () => ConfigDto): DynamicModule {
    return {
      module: ConfigModule,
      providers: [{ provide: CONFIG, useFactory: () => ConfigService.load(cls) }],
      exports: [CONFIG]
    };
  }
}
