import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request, Response } from 'express';
import { Observable, map } from 'rxjs';

import { ApiResult } from '../classes/api-result.class';
import { RAW } from '../decorators/raw-response.decorator';
import { Envelope } from '../types/envelope';

/** Wraps successful responses as {statusCode, message, data, meta}. */
@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (this.reflector.getAllAndOverride<boolean>(RAW, [context.getHandler(), context.getClass()])) {
      return next.handle();
    }
    const req = context.switchToHttp().getRequest<Request & { id?: string }>();
    const res = context.switchToHttp().getResponse<Response>();
    return next.handle().pipe(
      map((value): Envelope<unknown> => {
        const result = value instanceof ApiResult ? value : new ApiResult(value);
        return {
          statusCode: res.statusCode,
          message: 'OK',
          data: result.data,
          meta: { requestId: req.id, ...result.meta }
        };
      })
    );
  }
}
