import 'reflect-metadata';
import {
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import Decimal from 'decimal.js';
import { EntityManager } from 'typeorm';
import { CommissionService } from '../src/fees/commission.service';

describe('CommissionService', () => {
  let service: CommissionService;
  let manager: EntityManager;
  let query: jest.Mock;

  const eligiblePayment = {
    agentUserId: 'agent-1',
    agentWalletId: 'agent-wallet-1',
    agentWalletCurrencyCode: 'EGP',
    serviceFeeAmount: '2.50',
  };

  beforeEach(() => {
    query = jest.fn();
    manager = { query } as unknown as EntityManager;
    service = new CommissionService();
  });

  it('calculates the configured percentage of the service fee', async () => {
    query
      .mockResolvedValueOnce([eligiblePayment])
      .mockResolvedValueOnce([
        { commissionRuleId: 'rule-1', commissionRate: '20.0000' },
      ]);

    const calculation = await service.calculateForPayment(
      'payment-1',
      new Decimal('2.50'),
      new Date('2026-12-17T12:00:00.000Z'),
      manager,
    );

    expect(calculation).toMatchObject({
      commissionRuleId: 'rule-1',
      agentUserId: 'agent-1',
      agentWalletId: 'agent-wallet-1',
      agentWalletCurrencyCode: 'EGP',
      commissionRate: new Decimal('20'),
      commissionAmount: new Decimal('0.50'),
    });
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[1][0]).toContain('FROM commission_rule');
    expect(query.mock.calls[1][1]).toEqual([
      new Date('2026-12-17T12:00:00.000Z'),
    ]);
  });

  it('rounds a half-cent commission half-up', async () => {
    query
      .mockResolvedValueOnce([
        { ...eligiblePayment, serviceFeeAmount: '0.50' },
      ])
      .mockResolvedValueOnce([
        { commissionRuleId: 'rule-1', commissionRate: '1.0000' },
      ]);

    const calculation = await service.calculateForPayment(
      'payment-1',
      new Decimal('0.50'),
      new Date('2026-12-17T12:00:00.000Z'),
      manager,
    );

    expect(calculation?.commissionAmount.toFixed(2)).toBe('0.01');
  });

  it('skips commission lookup when payment has no agent actor', async () => {
    query.mockResolvedValueOnce([
      {
        agentUserId: null,
        agentWalletId: null,
        agentWalletCurrencyCode: null,
        serviceFeeAmount: '2.50',
      },
    ]);

    await expect(
      service.calculateForPayment(
        'payment-1',
        new Decimal('2.50'),
        new Date(),
        manager,
      ),
    ).resolves.toBeNull();
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('skips commission for a zero service fee without querying config', async () => {
    query.mockResolvedValueOnce([
      { ...eligiblePayment, serviceFeeAmount: '0.00' },
    ]);

    await expect(
      service.calculateForPayment(
        'payment-1',
        new Decimal(0),
        new Date(),
        manager,
      ),
    ).resolves.toBeNull();
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('creates no commission movement when the configured rate is zero', async () => {
    query
      .mockResolvedValueOnce([eligiblePayment])
      .mockResolvedValueOnce([
        { commissionRuleId: 'rule-1', commissionRate: '0.0000' },
      ]);

    await expect(
      service.calculateForPayment(
        'payment-1',
        new Decimal('2.50'),
        new Date(),
        manager,
      ),
    ).resolves.toBeNull();
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('rejects an eligible agent payment if no active commission rule exists', async () => {
    query
      .mockResolvedValueOnce([eligiblePayment])
      .mockResolvedValueOnce([]);

    await expect(
      service.calculateForPayment(
        'payment-1',
        new Decimal('2.50'),
        new Date(),
        manager,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects an agent without an initialized wallet', async () => {
    query.mockResolvedValueOnce([
      {
        agentUserId: 'agent-1',
        agentWalletId: null,
        agentWalletCurrencyCode: null,
        serviceFeeAmount: '2.50',
      },
    ]);

    await expect(
      service.calculateForPayment(
        'payment-1',
        new Decimal('2.50'),
        new Date(),
        manager,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('persists a commission snapshot through the caller transaction manager', async () => {
    const commission = {
      commissionId: 'commission-1',
      paymentId: 'payment-1',
      commissionRuleId: 'rule-1',
      agentUserId: 'agent-1',
      agentWalletId: 'agent-wallet-1',
      serviceFeeAmount: new Decimal('2.50'),
      commissionRate: new Decimal('20'),
      commissionAmount: new Decimal('0.50'),
      commissionStatus: 'CREDITED',
      creditedAt: new Date('2026-12-17T12:00:00.000Z'),
    };
    const repository = {
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => ({
        ...value,
        commissionId: 'commission-1',
      })),
    };
    const transactionManager = {
      getRepository: jest.fn(() => repository),
    } as unknown as EntityManager;

    await expect(
      service.record(
        transactionManager,
        'payment-1',
        {
          commissionRuleId: 'rule-1',
          agentUserId: 'agent-1',
          agentWalletId: 'agent-wallet-1',
          agentWalletCurrencyCode: 'EGP',
          serviceFeeAmount: new Decimal('2.50'),
          commissionRate: new Decimal('20'),
          commissionAmount: new Decimal('0.50'),
        },
        commission.creditedAt,
      ),
    ).resolves.toMatchObject(commission);
    expect(repository.save).toHaveBeenCalled();
  });
});
