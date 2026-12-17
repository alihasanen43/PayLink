import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsString, Matches } from 'class-validator';
import { TopUpMethod } from '../entities/top-up.entity';

export class TopUpDto {
  @ApiProperty({
    description: 'Amount in the wallet currency, with at most two decimal places',
    example: '125.00',
    type: String,
  })
  @IsString()
  @Matches(/^(?=.*[1-9])\d{1,16}(?:\.\d{1,2})?$/, {
    message: 'amount must be positive and fit numeric(18,2)',
  })
  amount!: string;

  @ApiProperty({ enum: TopUpMethod, example: TopUpMethod.CARD_SIMULATED })
  @IsEnum(TopUpMethod)
  method!: TopUpMethod;
}
