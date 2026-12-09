import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

/** z/x/y of a tile (Web Mercator, XYZ). x and y must also be below 2^z (checked by the service). */
export class TileParamsDto {
  @ApiProperty({ example: 15, minimum: 0, maximum: 22 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(22)
  z: number;

  @ApiProperty({ example: 25838 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  x: number;

  @ApiProperty({ example: 15305 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  y: number;
}
