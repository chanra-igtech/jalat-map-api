import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';

export class SyncQueryDto {
  @ApiPropertyOptional({
    default: false,
    description: 'Apply even if the User Service returns less than half of the stored places (normally refused as a safety check)'
  })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  force: boolean = false;
}

/** A sync run (places.common_place_syncs). */
export interface CommonPlaceSyncRecord {
  id: string;
  trigger: string;
  status: string;
  startedAt: string;
  finishedAt: string | null;
  fetched: number;
  inserted: number;
  updated: number;
  deleted: number;
  skipped: Record<string, number>;
  version: string | null;
  error: string | null;
}

export interface CommonPlacesStatus {
  /** false when USER_DB_URL is not configured. */
  enabled: boolean;
  intervalSeconds: number;
  /** Common places stored (and served). */
  count: number;
  /** Content version of the latest successful sync. */
  version: string;
  history: CommonPlaceSyncRecord[];
}
