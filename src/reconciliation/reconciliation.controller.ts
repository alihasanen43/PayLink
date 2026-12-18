import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ReconciliationService } from './reconciliation.service';
import { SettlementDto } from './settlement.dto';

@ApiTags('Reconciliation')
@Controller('reconciliation')
export class ReconciliationController {
  constructor(private readonly service: ReconciliationService) {}

  @Post('settlements')
  @ApiOperation({ summary: 'Store a settlement file and queue reconciliation' })
  submit(@Body() input: SettlementDto) { return this.service.submit(input); }

  @Post('settlements/:fileId/runs')
  @ApiOperation({ summary: 'Queue a new reconciliation run for a stored file' })
  rerun(@Param('fileId') fileId: string) { return this.service.rerun(fileId); }

  @Get('runs')
  @ApiOperation({ summary: 'List recent reconciliation runs' })
  list() { return this.service.list(); }

  @Get('runs/:runKey')
  @ApiOperation({ summary: 'Get a reconciliation run and its differences' })
  report(@Param('runKey') runKey: string) { return this.service.report(runKey); }
}
