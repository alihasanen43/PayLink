import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateBillerDto {
  @ApiProperty({ example: 'ElectroCo', maxLength: 255 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  billerName!: string;

  @ApiProperty({ example: 'REST' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  protocol!: string;

  @ApiProperty({ example: 'JSON' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  messageFormat!: string;

  @ApiProperty({ example: 'v1' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  integrationVersion!: string;

  @ApiProperty({ example: 'ACTIVE' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  billerStatus!: string;
}