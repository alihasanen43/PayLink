import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsUUID, Matches } from 'class-validator';

export class ApproveRefundRequestDto {
  @ApiProperty({ example: '25.00', type: String })
  @IsString()
  @Matches(/^(?=.*[1-9])\d{1,16}(?:\.\d{1,2})?$/)
  approvedAmount!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  creditWalletId!: string;
}
