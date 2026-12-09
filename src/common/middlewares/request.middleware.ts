import { LoggerService } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { NextFunction, Request, Response } from 'express';

import { httpDuration } from '@lib/prometheus';

const REQUEST_ID = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * Request id (incoming X-Request-Id or a new UUID, echoed back), access log and HTTP metrics.
 * The access log has the path without the query string: geocoding queries can contain addresses.
 */
export function requestMiddleware(logger: LoggerService) {
  return (req: Request & { id?: string; apiKeyId?: string }, res: Response, next: NextFunction) => {
    const incoming = req.header('x-request-id');
    req.id = incoming && REQUEST_ID.test(incoming) ? incoming : randomUUID();
    res.setHeader('X-Request-Id', req.id);
    const started = process.hrtime.bigint();
    res.on('finish', () => {
      const seconds = Number(process.hrtime.bigint() - started) / 1e9;
      const route = req.route?.path ? `${req.baseUrl}${req.route.path}` : 'unmatched';
      httpDuration.labels(req.method, route, String(res.statusCode)).observe(seconds);
      if (route === '/metrics' || route.startsWith('/health')) return;
      logger.log(
        {
          message: 'request',
          requestId: req.id,
          method: req.method,
          path: req.path,
          status: res.statusCode,
          ms: Math.round(seconds * 1000),
          apiKeyId: req.apiKeyId
        },
        'Http'
      );
    });
    next();
  };
}
