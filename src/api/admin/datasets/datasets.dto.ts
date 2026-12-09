import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Matches, Max, Min } from 'class-validator';

export class RegionQueryDto {
  @ApiPropertyOptional({ example: 'cambodia' })
  @IsOptional()
  @Matches(/^[a-z0-9-]{1,40}$/)
  region?: string;
}

export class HistoryQueryDto extends RegionQueryDto {
  @ApiPropertyOptional({ default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  limit: number = 50;
}
