import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsUUID, Matches, MaxLength } from 'class-validator';

export class FeeQuoteQueryDto {
  @ApiProperty({ format: 'uuid' })
  @IsString()
  @IsUUID()
  billerServiceId!: string;

  @ApiProperty({
    example: '100.00',
    description: 'Positive amount with at most two decimal places',
  })
  @IsString()
  @MaxLength(19)
  @Matches(/^(?=.*[1-9])(?:0|[1-9]\d{0,15})(?:\.\d{1,2})?$/)
  amount!: string;
}
