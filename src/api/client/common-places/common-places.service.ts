import { HttpStatus, Injectable } from '@nestjs/common';

import { AppError, ErrorCode } from '@common';
import { CommonPlaceRepository } from '@repositories';
import { TileParamsDto } from './common-places.dto';

/** Jalat's common places as vector tiles (synced from the User Service by the admin service). */
@Injectable()
export class CommonPlacesService {
  constructor(private readonly places: CommonPlaceRepository) {}

  /** The tile, or null when it has no common place. */
  tile({ z, x, y }: TileParamsDto): Promise<Buffer | null> {
    const n = 2 ** z;
    if (x >= n || y >= n) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.VALIDATION_FAILED, `x and y must be below ${n} at zoom ${z}`, [
        { field: x >= n ? 'x' : 'y', errors: [`must be below 2^z (${n})`] }
      ]);
    }
    return this.places.$tile(z, x, y);
  }
}
