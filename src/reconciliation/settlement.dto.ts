import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsDateString, IsIn, IsString, Matches, ValidateNested } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class SettlementRecordDto {
  @ApiProperty() @IsString() reference!: string;
  @ApiProperty({ example: '125.50' }) @Matches(/^\d{1,16}\.\d{2}$/) amount!: string;
  @ApiProperty({ enum: ['RECEIVED', 'NOT_RECEIVED'] })
  @IsIn(['RECEIVED', 'NOT_RECEIVED']) outcome!: 'RECEIVED' | 'NOT_RECEIVED';
}

export class SettlementDto {
  @ApiProperty() @IsString() fileReference!: string;
  @ApiProperty() @IsString() billerCode!: string;
  @ApiProperty({ example: '2026-12-18' }) @IsDateString({ strict: true }) settlementDate!: string;
  @ApiProperty({ description: 'Whether the file covers the entire biller settlement day' })
  @IsBoolean() complete!: boolean;
  @ApiProperty({ type: [SettlementRecordDto] })
  @IsArray() @ValidateNested({ each: true }) @Type(() => SettlementRecordDto)
  records!: SettlementRecordDto[];
}
