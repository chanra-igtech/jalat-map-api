import 'reflect-metadata';

import { createApp, createLogger } from '@common';
import { AdminEnv, ConfigService } from '@lib/config';
import { AdminModule } from './admin.module';

async function main() {
  const config = ConfigService.load(AdminEnv);
  const logger = createLogger(config.LOG_LEVEL, 'map-admin-service');
  const app = await createApp({
    module: AdminModule.forRoot(config),
    config,
    logger,
    prefix: 'admin',
    cors: false,
    swagger: {
      title: 'Jalat Map Admin',
      path: 'admin/docs',
      apiKey: false,
      description: 'Internal only (never routed by the public edge). Authorization: Bearer <ADMIN_TOKEN>.'
    }
  });
  await app.listen(config.PORT, '0.0.0.0');
  logger.log(`map-admin-service listening on :${config.PORT}`, 'Bootstrap');
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
