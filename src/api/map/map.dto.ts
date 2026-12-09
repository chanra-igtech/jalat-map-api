import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';

export class StylesQueryDto {
  @ApiPropertyOptional({ enum: ['km', 'en', 'bilingual'], description: 'Only styles labelled in this language' })
  @IsOptional()
  @IsIn(['km', 'en', 'bilingual'])
  language?: 'km' | 'en' | 'bilingual';
}
