import { LoggerService } from '@nestjs/common';
import { WinstonModule } from 'nest-winston';
import * as winston from 'winston';

/** JSON lines on stdout: one object per log event, ready for Loki / docker logs. */
export function createLogger(level: string, service: string): LoggerService {
  return WinstonModule.createLogger({
    level,
    defaultMeta: { service },
    format: winston.format.combine(winston.format.timestamp(), winston.format.errors({ stack: true }), winston.format.json()),
    transports: [new winston.transports.Console()]
  });
}
