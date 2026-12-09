import { HttpStatus, Injectable, OnModuleInit } from '@nestjs/common';

import { AppError, ErrorCode } from '../../common/errors';
import { ApiKeyRepository } from '../../repositories/api-key.repository';
import { ApiKeyRecord } from '../../repositories/interfaces/api-key.interface';
import { CreateApiKeyDto, UpdateApiKeyDto } from './api-keys.dto';

const notFound = () => new AppError(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, 'API key not found');

/** API key administration. The admin service owns the api schema: it creates it (idempotently) at start. */
@Injectable()
export class ApiKeysService implements OnModuleInit {
  constructor(private readonly keys: ApiKeyRepository) {}

  async onModuleInit() {
    await this.keys.ensureSchema();
  }

  /** The key is returned only here; only its hash is stored. */
  async create(body: CreateApiKeyDto): Promise<ApiKeyRecord & { key: string }> {
    const { key, record } = await this.keys.create(body);
    return { ...record, key };
  }

  list(): Promise<ApiKeyRecord[]> {
    return this.keys.list();
  }

  async get(id: string): Promise<ApiKeyRecord> {
    return (await this.keys.get(id)) ?? Promise.reject(notFound());
  }

  async update(id: string, body: UpdateApiKeyDto): Promise<ApiKeyRecord> {
    return (await this.keys.update(id, body)) ?? Promise.reject(notFound());
  }

  async revoke(id: string): Promise<ApiKeyRecord> {
    return (await this.keys.revoke(id)) ?? Promise.reject(notFound());
  }
}
