import { HttpException, HttpStatus, ValidationError } from '@nestjs/common';

import { ErrorCode } from '../constants';

/** An error with a stable errorCode; AppExceptionFilter sends it as the error envelope. */
export class AppError extends HttpException {
  constructor(
    status: number,
    override readonly errorCode: ErrorCode,
    message: string,
    readonly details?: unknown,
    readonly headers?: Record<string, string>
  ) {
    super({ statusCode: status, message, errorCode, details }, status);
  }
}

/** class-validator errors → 422 with one entry per field (nested paths joined with '.'). */
export function validationError(errors: ValidationError[]): AppError {
  const details: { field: string; errors: string[] }[] = [];
  const walk = (list: ValidationError[], prefix: string) => {
    for (const e of list) {
      const field = prefix ? `${prefix}.${e.property}` : e.property;
      if (e.constraints) details.push({ field, errors: Object.values(e.constraints) });
      if (e.children?.length) walk(e.children, field);
    }
  };
  walk(errors, '');
  const first = details[0];
  return new AppError(
    HttpStatus.UNPROCESSABLE_ENTITY,
    ErrorCode.VALIDATION_FAILED,
    first ? `${first.field}: ${first.errors[0]}` : 'Validation failed',
    details
  );
}
