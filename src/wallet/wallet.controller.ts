import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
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
}
