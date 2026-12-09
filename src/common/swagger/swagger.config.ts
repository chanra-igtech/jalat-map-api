import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import basicAuth from 'express-basic-auth';

import { ConfigDto } from '@lib/config';

/** Swagger UI at `${path}` and the JSON at `${path}-json`; basic auth when credentials are configured. */
export function setupSwagger(app: INestApplication, config: ConfigDto, opts: { title: string; description: string; path: string; apiKey: boolean }) {
  if (!config.SWAGGER_ENABLED) return;
  if (config.SWAGGER_USER && config.SWAGGER_PASSWORD) {
    app.use(
      [`/${opts.path}`, `/${opts.path}-json`],
      basicAuth({ users: { [config.SWAGGER_USER]: config.SWAGGER_PASSWORD }, challenge: true, realm: 'Jalat Map API docs' })
    );
  }
  const builder = new DocumentBuilder().setTitle(opts.title).setDescription(opts.description).setVersion('1.0');
  if (opts.apiKey) builder.addApiKey({ type: 'apiKey', in: 'header', name: 'x-api-key' }, 'api-key');
  else builder.addBearerAuth();
  const document = SwaggerModule.createDocument(app, builder.build());
  SwaggerModule.setup(opts.path, app, document, {
    jsonDocumentUrl: `${opts.path}-json`,
    swaggerOptions: { persistAuthorization: true, displayRequestDuration: true }
  });
}
