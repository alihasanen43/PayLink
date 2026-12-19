import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiConflictResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AdminApiKeyGuard } from '../accounts/admin-api-key.guard';
import { ApproveRefundRequestDto } from './dto/approve-refund-request.dto';
import { DailyPaidTotalQueryDto } from './dto/daily-paid-total-query.dto';
import { RejectRefundRequestDto } from './dto/reject-refund-request.dto';
import { TopUpDto } from './dto/top-up.dto';
import { TransactionQueryDto } from './dto/transaction-query.dto';
import { TopUp } from './entities/top-up.entity';
import { WalletService } from './wallet.service';

@ApiTags('wallets')
@Controller('wallets')
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  @Get(':id/balance')
  @ApiOperation({ summary: 'Get the ledger-derived wallet balance' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({
    schema: {
      example: { walletId: 'uuid', available: '125.00', held: '10.00' },
    },
  })
  async getBalance(
    @Param('id', ParseUUIDPipe) walletId: string,
  ): Promise<{ walletId: string; available: string; held: string }> {
    const balance = await this.walletService.getBalance(walletId);
    return {
      walletId,
      available: balance.available.toString(),
      held: balance.held.toString(),
    };
  }

  @Get(':id/transactions')
  @ApiOperation({ summary: 'Get paginated wallet transactions' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ description: 'Wallet transaction page' })
  async getTransactions(
    @Param('id', ParseUUIDPipe) walletId: string,
    @Query() query: TransactionQueryDto,
  ) {
    return this.walletService.getTransactions(walletId, query.page, query.limit);
  }

  @Get(':id/daily-paid-total')
  @UseGuards(AdminApiKeyGuard)
  @ApiHeader({ name: 'x-admin-key', required: true })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({
    summary: 'Report a wallet total for completed payments on a UTC date',
  })
  @ApiOkResponse({
    schema: {
      example: { walletId: 'uuid', date: '2026-12-18', total: '125.00' },
    },
  })
  @ApiBadRequestResponse({ description: 'Invalid date or wallet ID' })
  @ApiUnauthorizedResponse({ description: 'Invalid admin API key' })
  async getDailyPaidTotal(
    @Param('id', ParseUUIDPipe) walletId: string,
    @Query() query: DailyPaidTotalQueryDto,
  ): Promise<{ walletId: string; date: string; total: string }> {
    const total = await this.walletService.getDailyPaidTotal(
      walletId,
      new Date(`${query.date}T00:00:00.000Z`),
    );
    return { walletId, date: query.date, total: total.toFixed(2) };
  }

  @Post(':id/top-up')
  @ApiOperation({ summary: 'Create a simulated card or agent-cash top-up' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'Unique key for this top-up operation',
  })
  @ApiCreatedResponse({
    schema: {
      type: 'object',
      properties: {
        topUpId: { type: 'string', format: 'uuid' },
        walletId: { type: 'string', format: 'uuid' },
        topUpMethod: {
          type: 'string',
          enum: ['CARD_SIMULATED', 'AGENT_CASH'],
        },
        amount: { type: 'string', example: '125.00' },
        topUpStatus: { type: 'string', example: 'SUCCEEDED' },
        createdAt: { type: 'string', format: 'date-time' },
      },
    },
  })
  @ApiBadRequestResponse({ description: 'Invalid top-up data or missing key' })
  async topUp(
    @Param('id', ParseUUIDPipe) walletId: string,
    @Body() dto: TopUpDto,
    @Headers('idempotency-key') operationKey: string | undefined,
  ): Promise<TopUp> {
    if (!operationKey) {
      throw new BadRequestException('Idempotency-Key header is required');
    }
    return this.walletService.topUp(
      walletId,
      dto.amount,
      operationKey,
      dto.method,
    );
  }

  @Post('refunds/:id/approve')
  @UseGuards(AdminApiKeyGuard)
  @HttpCode(HttpStatus.OK)
  @ApiHeader({ name: 'x-admin-key', required: true })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'Unique key for this refund credit',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({ summary: 'Approve and credit a refund request' })
  @ApiOkResponse({ description: 'Approved refund credited to the wallet' })
  @ApiBadRequestResponse({ description: 'Invalid refund approval data' })
  @ApiConflictResponse({
    description: 'Refund request is not pending or approval terms differ',
  })
  @ApiNotFoundResponse({ description: 'Refund request or wallet not found' })
  @ApiUnauthorizedResponse({ description: 'Invalid admin API key' })
  async approveRefund(
    @Param('id', ParseUUIDPipe) refundRequestId: string,
    @Body() dto: ApproveRefundRequestDto,
    @Headers('idempotency-key') operationKey: string | undefined,
  ) {
    if (!operationKey) {
      throw new BadRequestException('Idempotency-Key header is required');
    }
    return this.walletService.approveRefundRequest(
      refundRequestId,
      dto.approvedAmount,
      dto.creditWalletId,
      operationKey,
    );
  }

  @Post('refunds/:id/reject')
  @UseGuards(AdminApiKeyGuard)
  @HttpCode(HttpStatus.OK)
  @ApiHeader({ name: 'x-admin-key', required: true })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({ summary: 'Reject a pending refund request' })
  @ApiOkResponse({ description: 'Refund request rejected without wallet credit' })
  @ApiBadRequestResponse({ description: 'Invalid rejection reason or request ID' })
  @ApiConflictResponse({ description: 'Only a pending refund can be rejected' })
  @ApiNotFoundResponse({ description: 'Refund request not found' })
  @ApiUnauthorizedResponse({ description: 'Invalid admin API key' })
  async rejectRefund(
    @Param('id', ParseUUIDPipe) refundRequestId: string,
    @Body() dto: RejectRefundRequestDto,
  ): Promise<void> {
    await this.walletService.rejectRefundRequest(refundRequestId, dto.reason);
  }
}
