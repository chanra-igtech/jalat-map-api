import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Request, Response } from 'express';

import { ErrorCode } from '../constants';
import { AppError } from './app-error';

const CODE_BY_STATUS: Record<number, ErrorCode> = {
  400: ErrorCode.BAD_REQUEST,
  401: ErrorCode.UNAUTHORIZED,
  403: ErrorCode.FORBIDDEN,
  404: ErrorCode.NOT_FOUND,
  422: ErrorCode.VALIDATION_FAILED,
  429: ErrorCode.RATE_LIMITED,
  502: ErrorCode.UPSTREAM_ERROR,
  503: ErrorCode.UPSTREAM_UNAVAILABLE,
  504: ErrorCode.UPSTREAM_TIMEOUT
};

/** Every error leaves as {statusCode, message, errorCode, details?, requestId}. */
@Catch()
export class AppExceptionFilter implements ExceptionFilter {
  private readonly log = new Logger('Exception');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request & { id?: string }>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let body: Record<string, unknown> = {
      statusCode: status,
      message: 'Internal server error',
      errorCode: ErrorCode.INTERNAL_ERROR
    };

    // Health checks keep Terminus' own body ({status, info, error, details}).
    if (exception instanceof HttpException && req.path.startsWith('/health')) {
      res.status(exception.getStatus()).json(exception.getResponse());
      return;
    }
    if (exception instanceof AppError) {
      status = exception.getStatus();
      body = exception.getResponse() as Record<string, unknown>;
      if (exception.headers) for (const [k, v] of Object.entries(exception.headers)) res.setHeader(k, v);
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const r = exception.getResponse();
      const message =
        typeof r === 'string'
          ? r
          : Array.isArray((r as { message?: unknown }).message)
            ? ((r as { message: string[] }).message[0] ?? exception.message)
            : String((r as { message?: unknown }).message ?? exception.message);
      body = { statusCode: status, message, errorCode: CODE_BY_STATUS[status] ?? `HTTP_${status}` };
    }

    if (status >= 500) {
      this.log.error(
        { requestId: req.id, path: req.path, errorCode: body.errorCode, message: body.message },
        exception instanceof Error ? exception.stack : undefined
      );
    }
    if (body.details === undefined) delete body.details;
    res.status(status).json({ ...body, statusCode: status, requestId: req.id });
  }
}
