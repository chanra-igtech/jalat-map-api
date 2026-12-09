import { DynamicModule, Module } from '@nestjs/common';

import { AdminApiModule } from './admin/admin.module';
import { ClientApiModule } from './client/client.module';

/**
 * Every API feature, by audience. Each app loads only its own side, so admin routes never reach
 * the public gateway:
 * - forClient(): the client API (map, geocoding, routing), in app.module.ts (gateway, public)
 * - forAdmin(): the admin API (api-keys, datasets), in app-admin.module.ts (admin service, internal)
 */
@Module({})
export class ApiModule {
  static forClient(): DynamicModule {
    return { module: ApiModule, imports: [ClientApiModule] };
  }

  static forAdmin(): DynamicModule {
    return { module: ApiModule, imports: [AdminApiModule] };
  }
}
