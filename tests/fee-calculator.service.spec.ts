import 'reflect-metadata';
import {
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import Decimal from 'decimal.js';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DataSource } from 'typeorm';
import { FeeCalculatorService } from '../src/fees/fee-calculator.service';
import { FeeStrategyRegistry } from '../src/fees/fee-strategy.registry';
import { FeeQuoteQueryDto } from '../src/fees/dto/fee-quote-query.dto';
import { FeesController } from '../src/fees/fees.controller';
import { FixedFeeStrategy } from '../src/fees/strategies/fixed-fee.strategy';
import { FeeRuleParameters } from '../src/fees/strategies/fee-strategy.interface';
import { PercentageFeeStrategy } from '../src/fees/strategies/percentage-fee.strategy';
import { PromotionFeeStrategy } from '../src/fees/strategies/promotion-fee.strategy';
import { TieredFeeStrategy } from '../src/fees/strategies/tiered-fee.strategy';

const rule = (
  overrides: Partial<FeeRuleParameters> = {},
): FeeRuleParameters => ({
  calculationType: 'FIXED',
  billerServiceId: 'service-1',
  billerId: 'biller-1',
  fixedFee: new Decimal('2.50'),
  percentageRate: null,
  minimumFee: null,
  tierThreshold: null,
  feeAtOrBelowThreshold: null,
  feeAboveThreshold: null,
  ...overrides,
});

const feeRuleRow = (overrides: Record<string, unknown> = {}) => ({
  calculationType: 'FIXED',
  billerServiceId: 'service-1',
  billerId: 'biller-1',
  minimumAmount: '0.01',
  maximumAmount: '10000.00',
  fixedFee: '2.50',
  percentageRate: null,
  minimumFee: null,
  tierThreshold: null,
  feeAtOrBelowThreshold: null,
  feeAboveThreshold: null,
  ...overrides,
});

describe('fee strategies', () => {
  it('rounds individual strategy results half-up to two decimal places', () => {
    const fixedRule = rule({ fixedFee: new Decimal('0.005') });
    const percentageRule = rule({
      calculationType: 'PERCENTAGE',
      percentageRate: new Decimal('1'),
      minimumFee: null,
    });
    const tieredRule = rule({
      calculationType: 'TIERED',
      tierThreshold: new Decimal('200'),
      feeAtOrBelowThreshold: new Decimal('0.005'),
      feeAboveThreshold: new Decimal('0.005'),
    });

    expect(
      new FixedFeeStrategy()
        .calculate(new Decimal('1'), fixedRule)
        .toFixed(2),
    ).toBe('0.01');
    expect(
      new PercentageFeeStrategy()
        .calculate(new Decimal('0.50'), percentageRule)
        .toFixed(2),
    ).toBe('0.01');
    expect(
      new TieredFeeStrategy()
        .calculate(new Decimal('200'), tieredRule)
        .toFixed(2),
    ).toBe('0.01');
    expect(
      new PromotionFeeStrategy(
        new FixedFeeStrategy(),
        {
          billerId: 'biller-1',
          startsAt: new Date('2026-12-17T00:00:00.000Z'),
          endsAt: new Date('2026-12-17T23:59:59.999Z'),
          isActive: true,
        },
        new Date('2026-12-17T12:00:00.000Z'),
      )
        .calculate(new Decimal('1'), fixedRule)
        .toFixed(2),
    ).toBe('0.00');
  });

  it('uses the below/equal tier at 200 and the upper tier above 200', () => {
    const strategy = new TieredFeeStrategy();
    const tieredRule = rule({
      calculationType: 'TIERED',
      tierThreshold: new Decimal('200'),
      feeAtOrBelowThreshold: new Decimal('2'),
      feeAboveThreshold: new Decimal('4'),
    });

    expect(strategy.calculate(new Decimal('200'), tieredRule).toFixed(2)).toBe(
      '2.00',
    );
    expect(
      strategy.calculate(new Decimal('200.01'), tieredRule).toFixed(2),
    ).toBe('4.00');
  });

  it('applies the configured minimum fee to a percentage result', () => {
    const strategy = new PercentageFeeStrategy();
    const percentageRule = rule({
      calculationType: 'PERCENTAGE',
      fixedFee: null,
      percentageRate: new Decimal('1.5'),
      minimumFee: new Decimal('1'),
    });

    expect(
      strategy.calculate(new Decimal('10'), percentageRule).toFixed(2),
    ).toBe('1.00');
  });

  it('waives the fee only for an active promotion in its biller window', () => {
    const effectiveAt = new Date('2026-12-17T12:00:00.000Z');
    const promotion = {
      billerId: 'biller-1',
      startsAt: new Date('2026-12-17T00:00:00.000Z'),
      endsAt: new Date('2026-12-17T23:59:59.999Z'),
      isActive: true,
    };
    const fixed = new FixedFeeStrategy();

    expect(
      new PromotionFeeStrategy(fixed, promotion, effectiveAt)
        .calculate(new Decimal('10'), rule())
        .toFixed(2),
    ).toBe('0.00');
    expect(
      new PromotionFeeStrategy(
        fixed,
        { ...promotion, startsAt: new Date('2026-12-18T00:00:00.000Z') },
        effectiveAt,
      )
        .calculate(new Decimal('10'), rule())
        .toFixed(2),
    ).toBe('2.50');
    expect(
      new PromotionFeeStrategy(
        fixed,
        { ...promotion, billerId: 'other-biller' },
        effectiveAt,
      )
        .calculate(new Decimal('10'), rule())
        .toFixed(2),
    ).toBe('2.50');
  });
});

describe('FeeCalculatorService', () => {
  let dataSource: DataSource;
  let registry: FeeStrategyRegistry;
  let service: FeeCalculatorService;

  beforeEach(() => {
    dataSource = {
      query: jest.fn(),
    } as unknown as DataSource;
    registry = new FeeStrategyRegistry(
      new FixedFeeStrategy(),
      new PercentageFeeStrategy(),
      new TieredFeeStrategy(),
    );
    service = new FeeCalculatorService(dataSource, registry);
  });

  it('loads the active rule and rounds a half-cent percentage fee half-up', async () => {
    const query = dataSource.query as jest.Mock;
    query
      .mockResolvedValueOnce([
        feeRuleRow({
          calculationType: 'PERCENTAGE',
          fixedFee: null,
          percentageRate: '1',
        }),
      ])
      .mockResolvedValueOnce([]);

    await expect(
      service.quote(
        'service-1',
        '0.50',
        new Date('2026-12-17T12:00:00.000Z'),
      ),
    ).resolves.toEqual({
      amount: '0.50',
      fee: '0.01',
      total: '0.51',
    });
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[0][0]).toContain('FROM fee_rule fr');
    expect(query.mock.calls[0][0]).toContain('JOIN biller_service bs');
    expect(query.mock.calls[1][0]).toContain('FROM promotion p');
  });

  it('rejects equally effective active rules instead of choosing one arbitrarily', async () => {
    const query = dataSource.query as jest.Mock;
    const effectiveFrom = new Date('2026-12-17T00:00:00.000Z');
    query
      .mockResolvedValueOnce([
        feeRuleRow({ effectiveFrom, fixedFee: '2.50' }),
        feeRuleRow({ effectiveFrom, fixedFee: '4.00' }),
      ])
      .mockResolvedValueOnce([]);

    await expect(
      service.quote('service-1', '100.00', effectiveFrom),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('continues to use the newest effective rule when start dates differ', async () => {
    const query = dataSource.query as jest.Mock;
    query
      .mockResolvedValueOnce([
        feeRuleRow({
          effectiveFrom: new Date('2026-12-17T00:00:00.000Z'),
          fixedFee: '4.00',
        }),
        feeRuleRow({
          effectiveFrom: new Date('2026-12-16T00:00:00.000Z'),
          fixedFee: '2.50',
        }),
      ])
      .mockResolvedValueOnce([]);

    await expect(
      service.quote('service-1', '100.00', new Date('2026-12-17T12:00:00.000Z')),
    ).resolves.toEqual({
      amount: '100.00',
      fee: '4.00',
      total: '104.00',
    });
  });

  it('loads a matching active promotion from the database and returns a zero fee', async () => {
    const query = dataSource.query as jest.Mock;
    query
      .mockResolvedValueOnce([feeRuleRow()])
      .mockResolvedValueOnce([
        {
          billerId: 'biller-1',
          startsAt: new Date('2026-12-17T00:00:00.000Z'),
          endsAt: new Date('2026-12-17T23:59:59.999Z'),
          isActive: true,
        },
      ]);

    await expect(
      service.quote('service-1', '10.00', new Date('2026-12-17T12:00:00.000Z')),
    ).resolves.toEqual({
      amount: '10.00',
      fee: '0.00',
      total: '10.00',
    });
    expect(query.mock.calls[1][1]).toEqual([
      'biller-1',
      new Date('2026-12-17T12:00:00.000Z'),
    ]);
  });

  it('rejects invalid quote amounts before querying configuration', async () => {
    await expect(service.quote('service-1', '-1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(dataSource.query).not.toHaveBeenCalled();
  });

  it.each(['0.99', '10000.01'])(
    'rejects amount %s outside configured biller service limits',
    async (amount) => {
      (dataSource.query as jest.Mock).mockResolvedValueOnce([
        feeRuleRow({
          minimumAmount: '1.00',
          maximumAmount: '10000.00',
        }),
      ]);

      await expect(service.quote('service-1', amount)).rejects.toThrow(
        'amount must be within the configured biller service limits',
      );
      expect(dataSource.query).toHaveBeenCalledTimes(1);
    },
  );

  it('rejects a service without an effective fee rule', async () => {
    (dataSource.query as jest.Mock).mockResolvedValueOnce([]);

    await expect(service.quote('service-1', '10.00')).rejects.toThrow(
      'No active fee rule is configured for this biller service',
    );
  });
});

describe('FeesController and quote validation', () => {
  it('passes validated quote inputs through to the calculator', async () => {
    const feeCalculator = {
      quote: jest.fn().mockResolvedValue({
        amount: '10.00',
        fee: '2.50',
        total: '12.50',
      }),
    };
    const controller = new FeesController(
      feeCalculator as unknown as FeeCalculatorService,
    );

    await expect(
      controller.quote({
        billerServiceId: '6a5a31b0-f5b3-4f25-9419-15df2f0ac48d',
        amount: '10.00',
      }),
    ).resolves.toEqual({
      amount: '10.00',
      fee: '2.50',
      total: '12.50',
    });
    expect(feeCalculator.quote).toHaveBeenCalledWith(
      '6a5a31b0-f5b3-4f25-9419-15df2f0ac48d',
      '10.00',
    );
  });

  it('rejects invalid biller service IDs and amounts in the query DTO', async () => {
    const dto = plainToInstance(FeeQuoteQueryDto, {
      billerServiceId: 'not-a-uuid',
      amount: '0.005',
    });

    const errors = await validate(dto);
    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining(['billerServiceId', 'amount']),
    );
  });
});
