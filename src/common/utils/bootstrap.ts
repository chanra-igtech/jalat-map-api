import { LoggerService, ValidationPipe, VersioningType } from '@nestjs/common';
import { NestFactory, Reflector } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import compression from 'compression';
import helmet from 'helmet';

import { ConfigDto } from '@lib/config';
import { validationError } from '../exceptions/app-error';
import { AppExceptionFilter } from '../exceptions/app-exception-filter';
import { EnvelopeInterceptor } from '../interceptors/envelope.interceptor';
import { requestMiddleware } from '../middlewares/request.middleware';
import { setupSwagger } from '../swagger/swagger.config';

export interface BootOptions {
  module: unknown;
  config: ConfigDto & { PORT: number };
  logger: LoggerService;
  /** URL prefix before /v1, e.g. 'api' → /api/v1/... */
  prefix: string;
  swagger: { title: string; description: string; path: string; apiKey: boolean };
  cors: boolean;
}

/** Express settings, envelope, errors, validation (422), versioned routes, Swagger. */
export async function createApp(opts: BootOptions): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(opts.module as never, {
    logger: opts.logger,
    bufferLogs: true
  });
  app.set('trust proxy', true);
  app.set('x-powered-by', false);
  app.useBodyParser('json', { limit: '1mb' });
  app.use(requestMiddleware(opts.logger));
  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(compression());
  if (opts.cors) {
    app.enableCors({
      origin: true,
      allowedHeaders: ['Content-Type', 'x-api-key', 'x-request-id'],
      exposedHeaders: ['X-Request-Id', 'X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset', 'Retry-After'],
      maxAge: 600
    });
  }
  app.setGlobalPrefix(opts.prefix, { exclude: ['health', 'health/live', 'metrics'] });
  app.enableVersioning({ type: VersioningType.URI, prefix: 'v' });
  app.useGlobalFilters(new AppExceptionFilter());
  app.useGlobalInterceptors(new EnvelopeInterceptor(app.get(Reflector)));
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      exceptionFactory: validationError
    })
  );
  setupSwagger(app, opts.config, opts.swagger);
  app.enableShutdownHooks();
  return app;
}
