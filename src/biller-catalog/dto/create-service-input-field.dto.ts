import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateServiceInputFieldDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  billerServiceId!: string;

  @ApiProperty({ example: 'accountNumber' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  fieldKey!: string;

  @ApiProperty({ example: 'Account Number' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fieldLabel!: string;

  @ApiProperty({ example: 'STRING' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  dataType!: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  isRequired!: boolean;

  @ApiPropertyOptional({ example: '^[0-9]{10}$', nullable: true })
  @IsOptional()
  @IsString()
  validationRule?: string | null;

  @ApiProperty({ example: 1, minimum: 0 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  displayOrder!: number;
}