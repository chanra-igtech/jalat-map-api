import { CanActivate, ExecutionContext, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'crypto';
import { Request } from 'express';

import { AdminConfigDto, CONFIG } from '@lib/config';
import { ErrorCode } from '../constants';
import { AppError } from '../exceptions/app-error';

/** Every admin endpoint needs `Authorization: Bearer <ADMIN_TOKEN>`. */
@Injectable()
export class AdminTokenGuard implements CanActivate {
  private readonly expected: Buffer;

  constructor(@Inject(CONFIG) config: AdminConfigDto) {
    this.expected = createHash('sha256').update(config.ADMIN_TOKEN).digest();
  }

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (req.path.startsWith('/health') || req.path === '/metrics') return true;
    const token = /^Bearer (.+)$/.exec(req.header('authorization') ?? '')?.[1];
    // Compare digests: constant time and independent of the token length.
    if (!token || !timingSafeEqual(createHash('sha256').update(token).digest(), this.expected)) {
      throw new AppError(HttpStatus.UNAUTHORIZED, ErrorCode.UNAUTHORIZED, 'Admin token required');
    }
    return true;
  }
}
