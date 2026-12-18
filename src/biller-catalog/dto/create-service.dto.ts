import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateServiceDto {
  @ApiProperty({ example: 'Electricity' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  serviceName!: string;

  @ApiProperty({ example: 'ELECTRICITY' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  serviceType!: string;

  @ApiProperty({ example: 'ACTIVE' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  serviceStatus!: string;
}