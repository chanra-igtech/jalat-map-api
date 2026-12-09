import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { promises as fs } from 'fs';
import { join } from 'path';

import { AppError, ErrorCode } from '@common';
import { CONFIG, ConfigDto } from '@lib/config';
import { Manifest } from './dataset.interface';

/** Reads the active dataset's manifest.json, re-reading it when `active` points elsewhere. */
@Injectable()
export class DatasetService {
  private cached?: { target: string; manifest: Manifest; checkedAt: number };

  constructor(@Inject(CONFIG) private readonly config: ConfigDto) {}

  get regionDir(): string {
    return join(this.config.MAP_DATA_DIR, this.config.REGION);
  }

  async manifest(): Promise<Manifest> {
    const now = Date.now();
    if (this.cached && now - this.cached.checkedAt < 5000) return this.cached.manifest;
    try {
      const target = await fs.realpath(join(this.regionDir, 'active'));
      if (this.cached?.target !== target) {
        const manifest = JSON.parse(await fs.readFile(join(target, 'manifest.json'), 'utf8')) as Manifest;
        this.cached = { target, manifest, checkedAt: now };
      } else {
        this.cached.checkedAt = now;
      }
      return this.cached.manifest;
    } catch (e) {
      throw new AppError(
        HttpStatus.SERVICE_UNAVAILABLE,
        ErrorCode.DATASET_UNAVAILABLE,
        `No active dataset for region ${this.config.REGION}`,
        { reason: (e as Error).message }
      );
    }
  }
}
