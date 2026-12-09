import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsLatitude, IsLongitude, IsNumber } from 'class-validator';

export class LatLonDto {
  @ApiProperty({ example: 11.5564, description: 'Latitude, WGS84' })
  @Type(() => Number)
  @IsNumber()
  @IsLatitude()
  lat: number;

  @ApiProperty({ example: 104.916, description: 'Longitude, WGS84' })
  @Type(() => Number)
  @IsNumber()
  @IsLongitude()
  lon: number;
}
