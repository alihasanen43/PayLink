import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { TopUpDto } from '../src/wallet/dto/top-up.dto';
import { TransactionQueryDto } from '../src/wallet/dto/transaction-query.dto';
import { TopUpMethod } from '../src/wallet/entities/top-up.entity';
import { WalletController } from '../src/wallet/wallet.controller';
import { WalletService } from '../src/wallet/wallet.service';

describe('WalletController', () => {
  const service = {
    getBalance: jest.fn(),
    getTransactions: jest.fn(),
    topUp: jest.fn(),
  };
  let controller: WalletController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new WalletController(service as unknown as WalletService);
  });

  it('returns exact decimal strings for a wallet balance', async () => {
    service.getBalance.mockResolvedValue({
      available: { toString: () => '123.45' },
      held: { toString: () => '10.00' },
    });

    await expect(
      controller.getBalance('d39dbb78-127d-4c0c-9099-c9c60148ced5'),
    ).resolves.toEqual({
      walletId: 'd39dbb78-127d-4c0c-9099-c9c60148ced5',
      available: '123.45',
      held: '10.00',
    });
  });

  it('returns paginated transactions', async () => {
    const page = { data: [{ walletTransactionId: 'tx-1' }], page: 2, limit: 5, total: 6 };
    service.getTransactions.mockResolvedValue(page);

    await expect(
      controller.getTransactions(
        'd39dbb78-127d-4c0c-9099-c9c60148ced5',
        { page: 2, limit: 5 },
      ),
    ).resolves.toBe(page);
    expect(service.getTransactions).toHaveBeenCalledWith(
      'd39dbb78-127d-4c0c-9099-c9c60148ced5',
      2,
      5,
    );
  });

  it('submits a top-up with its idempotency key and method', async () => {
    const topUp = { topUpId: 'top-up-1' };
    service.topUp.mockResolvedValue(topUp);

    await expect(
      controller.topUp(
        'd39dbb78-127d-4c0c-9099-c9c60148ced5',
        { amount: '25.50', method: TopUpMethod.CARD_SIMULATED },
        'request-key-1',
      ),
    ).resolves.toBe(topUp);
    expect(service.topUp).toHaveBeenCalledWith(
      'd39dbb78-127d-4c0c-9099-c9c60148ced5',
      '25.50',
      'request-key-1',
      TopUpMethod.CARD_SIMULATED,
    );
  });

  it('rejects a top-up without the idempotency header', async () => {
    await expect(
      controller.topUp(
        'd39dbb78-127d-4c0c-9099-c9c60148ced5',
        { amount: '25.50', method: TopUpMethod.AGENT_CASH },
        undefined,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('validates top-up money strings and top-up methods', async () => {
    const valid = plainToInstance(TopUpDto, {
      amount: '999.99',
      method: TopUpMethod.AGENT_CASH,
    });
    const invalid = plainToInstance(TopUpDto, {
      amount: '1.001',
      method: 'UNSUPPORTED',
    });

    await expect(validate(valid)).resolves.toHaveLength(0);
    await expect(validate(invalid)).resolves.toHaveLength(2);
  });

  it('validates pagination boundaries', async () => {
    const valid = plainToInstance(TransactionQueryDto, {
      page: '1',
      limit: '100',
    });
    const invalid = plainToInstance(TransactionQueryDto, {
      page: '0',
      limit: '101',
    });

    await expect(validate(valid)).resolves.toHaveLength(0);
    await expect(validate(invalid)).resolves.toHaveLength(2);
  });
});
