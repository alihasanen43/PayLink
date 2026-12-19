import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsObject, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';

export class PayBillDto {
  @ApiProperty({ format: 'uuid', description: 'The customer whose wallet pays' })
  @IsUUID()
  customerUserId!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Set when an agent pays on behalf of the customer' })
  @IsOptional()
  @IsUUID()
  agentUserId?: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  billerServiceId!: string;

  @ApiProperty({ example: '350.00', description: 'Bill amount in EGP as a decimal string' })
  @Matches(/^\d+(\.\d{1,2})?$/, { message: 'amount must be a positive decimal with at most 2 decimal places' })
  amount!: string;

  @ApiProperty({ example: { meterNumber: '12345678' }, description: 'Values for the service input fields' })
  @IsObject()
  customerInputs!: Record<string, string>;
}

export class InquireBillDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  billerServiceId!: string;

  @ApiProperty({ example: { meterNumber: '12345678' } })
  @IsObject()
  customerInputs!: Record<string, string>;
}

export class TopUpNetCallbackDto {
  @ApiProperty({ description: "PayLink's payment reference" })
  @IsString()
  @MaxLength(255)
  paymentReference!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  externalPaymentReference?: string;

  @ApiPropertyOptional({ description: 'Unique id of this delivery, used to ignore duplicates' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  eventId?: string;

  @ApiProperty({ enum: ['success', 'failed'] })
  @IsIn(['success', 'failed'])
  status!: 'success' | 'failed';
}
