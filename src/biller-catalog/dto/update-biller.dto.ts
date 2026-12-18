import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UpdateBillerDto {
  @ApiPropertyOptional({ example: 'ElectroCo Updated' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  billerName?: string;

  @ApiPropertyOptional({ example: 'REST' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  protocol?: string;

  @ApiPropertyOptional({ example: 'JSON' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  messageFormat?: string;

  @ApiPropertyOptional({ example: 'v2' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  integrationVersion?: string;
}