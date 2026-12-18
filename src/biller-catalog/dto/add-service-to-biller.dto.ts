import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsNumber,
  IsString,
  IsNotEmpty,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class AddServiceToBillerDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  serviceId!: string;

  @ApiProperty({ example: 'ELEC' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  externalServiceCode!: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  supportsInquiry!: boolean;

  @ApiProperty({ example: 10, minimum: 0 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  minimumAmount!: number;

  @ApiProperty({ example: 5000, minimum: 0.01 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  maximumAmount!: number;

  @ApiProperty({ example: 'ACTIVE' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  serviceStatus!: string;
}