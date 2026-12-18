import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UpdateServiceDto {
  @ApiPropertyOptional({ example: 'Electricity' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  serviceName?: string;

  @ApiPropertyOptional({ example: 'ELECTRICITY' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  serviceType?: string;
}