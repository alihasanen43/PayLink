import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import Decimal from 'decimal.js';
import { DataSource } from 'typeorm';
import { CommissionService } from '../src/fees/commission.service';
import { FeeCalculatorService } from '../src/fees/fee-calculator.service';
import { FeeStrategyRegistry } from '../src/fees/fee-strategy.registry';
import { FixedFeeStrategy } from '../src/fees/strategies/fixed-fee.strategy';
import { PercentageFeeStrategy } from '../src/fees/strategies/percentage-fee.strategy';
import { TieredFeeStrategy } from '../src/fees/strategies/tiered-fee.strategy';
import { AuditService } from '../src/audit/audit.service';
import { InsufficientFundsException } from '../src/wallet/exceptions/insufficient-funds.exception';
import { LedgerService } from '../src/wallet/ledger.service';
import { TopUpMethod } from '../src/wallet/entities/top-up.entity';
import { WalletService } from '../src/wallet/wallet.service';

interface BillableServiceFixture {
  billerId: string;
  billerServiceId: string;
}

interface WalletFixture {
  userId: string;
  walletId: string;
}

interface PaymentFixtureOptions {
  customerUserId: string;
  walletId: string;
  billerServiceId: string;
  feeRuleId: string;
  agentUserId?: string | null;
  billAmount?: string;
  serviceFee?: string;
  paymentState?: string;
  completedAt?: Date | null;
}

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

describe('PostgreSQL financial hard cases', () => {
  let database: DataSource;
  let adminUrl: string;
  let databaseName: string;
  let commissionService: CommissionService;
  let feeCalculator: FeeCalculatorService;
  let ledgerService: LedgerService;
  let walletService: WalletService;

  beforeAll(async () => {
    if (!TEST_DATABASE_URL) {
      throw new Error(
        'TEST_DATABASE_URL is required for the PostgreSQL hard-case tests. Run npm test (which provisions PostgreSQL with Docker) or set TEST_DATABASE_URL to a PostgreSQL test server.',
      );
    }
    adminUrl = TEST_DATABASE_URL;

    // Use a private database so this suite never shares state with other suites.
    databaseName = `paylink_hard_${randomUUID().replace(/-/g, '')}`;
    const admin = new DataSource({ type: 'postgres', url: adminUrl });
    await admin.initialize();
    try {
      await admin.query(`CREATE DATABASE "${databaseName}"`);
    } finally {
      await admin.destroy();
    }

    const url = new URL(adminUrl);
    url.pathname = `/${databaseName}`;
    // The shared data source reads DATABASE_URL when it is first imported,
    // so set it before the (deliberately lazy) import below.
    process.env.DATABASE_URL = url.toString();
    const { default: dataSource } = await import('../src/database/data-source');

    database = dataSource;
    await database.initialize();
    await database.runMigrations();

    commissionService = new CommissionService();
    feeCalculator = new FeeCalculatorService(
      database,
      new FeeStrategyRegistry(
        new FixedFeeStrategy(),
        new PercentageFeeStrategy(),
        new TieredFeeStrategy(),
      ),
    );
    ledgerService = new LedgerService(database);
    walletService = new WalletService(
      database,
      ledgerService,
      new AuditService(database),
      commissionService,
    );
  }, 60_000);

  afterAll(async () => {
    if (database?.isInitialized) {
      await database.destroy();
    }
    if (databaseName && adminUrl) {
      const admin = new DataSource({ type: 'postgres', url: adminUrl });
      await admin.initialize();
      try {
        await admin.query(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
      } finally {
        await admin.destroy();
      }
    }
  }, 30_000);

  const createBillerService = async (): Promise<BillableServiceFixture> => {
    const suffix = randomUUID();
    const [biller] = await database.query<{ billerId: string }[]>(
      `
        INSERT INTO "biller" (
          "biller_name",
          "protocol",
          "message_format",
          "integration_version",
          "biller_status"
        )
        VALUES ($1, 'TEST', 'JSON', '1', 'ACTIVE')
        RETURNING "biller_id" AS "billerId"
      `,
      [`Test biller ${suffix}`],
    );
    const [service] = await database.query<{ serviceId: string }[]>(
      `
        INSERT INTO "service" (
          "service_name",
          "service_type",
          "service_status"
        )
        VALUES ($1, $2, 'ACTIVE')
        RETURNING "service_id" AS "serviceId"
      `,
      [`Test service ${suffix}`, `TEST_${suffix.replace(/-/g, '')}`],
    );
    const [billerService] = await database.query<{
      billerServiceId: string;
    }[]>(
      `
        INSERT INTO "biller_service" (
          "biller_id",
          "service_id",
          "external_service_code",
          "minimum_amount",
          "maximum_amount",
          "service_status"
        )
        VALUES ($1, $2, $3, 0.01, 10000.00, 'ACTIVE')
        RETURNING "biller_service_id" AS "billerServiceId"
      `,
      [biller.billerId, service.serviceId, `TEST_${suffix}`],
    );
    return {
      billerId: biller.billerId,
      billerServiceId: billerService.billerServiceId,
    };
  };

  const createFixedFeeRule = async (
    billerServiceId: string,
    fee = '2.50',
  ): Promise<string> => {
    const [feeRule] = await database.query<{ feeRuleId: string }[]>(
      `
        INSERT INTO "fee_rule" (
          "biller_service_id",
          "calculation_type",
          "fixed_fee",
          "effective_from"
        )
        VALUES ($1, 'FIXED', $2, TIMESTAMP '2000-01-01 00:00:00')
        RETURNING "fee_rule_id" AS "feeRuleId"
      `,
      [billerServiceId, fee],
    );
    return feeRule.feeRuleId;
  };

  const createWallet = async (
    role: 'CUSTOMER' | 'AGENT' = 'CUSTOMER',
  ): Promise<WalletFixture> => {
    const suffix = randomUUID();
    const [user] = await database.query<{ userId: string }[]>(
      `
        INSERT INTO "user_account" (
          "verification_level_id",
          "role",
          "full_name",
          "email",
          "phone",
          "password_hash",
          "account_status"
        )
        VALUES (1, $1, 'Postgres test user', $2, $3, 'test-hash', 'ACTIVE')
        RETURNING "user_id" AS "userId"
      `,
      [
        role,
        `test-${suffix}@example.test`,
        `+20${suffix.replace(/-/g, '').slice(0, 10)}`,
      ],
    );
    const [wallet] = await database.query<{ walletId: string }[]>(
      `
        INSERT INTO "wallet" ("owner_user_id", "currency_code")
        VALUES ($1, 'EGP')
        RETURNING "wallet_id" AS "walletId"
      `,
      [user.userId],
    );
    return { userId: user.userId, walletId: wallet.walletId };
  };

  const createPayment = async (
    options: PaymentFixtureOptions,
  ): Promise<string> => {
    const billAmount = options.billAmount ?? '10.00';
    const serviceFee = options.serviceFee ?? '2.50';
    const totalAmount = new Decimal(billAmount)
      .plus(serviceFee)
      .toFixed(2);
    const [payment] = await database.query<{ paymentId: string }[]>(
      `
        INSERT INTO "payment" (
          "customer_user_id",
          "agent_user_id",
          "funding_wallet_id",
          "payment_reference",
          "bill_amount",
          "service_fee",
          "total_amount",
          "payment_state",
          "completed_at",
          "biller_service_id",
          "fee_rule_id"
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        RETURNING "payment_id" AS "paymentId"
      `,
      [
        options.customerUserId,
        options.agentUserId ?? null,
        options.walletId,
        `payment-${randomUUID()}`,
        billAmount,
        serviceFee,
        totalAmount,
        options.paymentState ?? 'INITIATED',
        options.completedAt ?? null,
        options.billerServiceId,
        options.feeRuleId,
      ],
    );
    return payment.paymentId;
  };

  it('releases a rejected-payment hold and balances its wallet ledger entries', async () => {
    const billable = await createBillerService();
    const feeRuleId = await createFixedFeeRule(billable.billerServiceId);
    const customer = await createWallet();
    await walletService.topUp(
      customer.walletId,
      '500.00',
      `topup-${randomUUID()}`,
      TopUpMethod.CARD_SIMULATED,
    );
    const paymentId = await createPayment({
      customerUserId: customer.userId,
      walletId: customer.walletId,
      billerServiceId: billable.billerServiceId,
      feeRuleId,
      billAmount: '97.50',
      paymentState: 'FAILED',
    });

    const hold = await walletService.hold(
      paymentId,
      '100.00',
      `hold-${randomUUID()}`,
    );
    await walletService.release(hold.holdId, `release-${randomUUID()}`);

    const balance = await walletService.getBalance(customer.walletId);
    const [savedHold] = await database.query<{ holdStatus: string }[]>(
      `
        SELECT "hold_status" AS "holdStatus"
        FROM "wallet_hold"
        WHERE "payment_id" = $1
      `,
      [paymentId],
    );
    const ledgerTotals = await database.query<
      { balanceBucket: string; netAmount: string }[]
    >(
      `
        SELECT
          le."balance_bucket" AS "balanceBucket",
          SUM(
            CASE
              WHEN le."direction" = 'CREDIT' THEN le."amount"
              ELSE -le."amount"
            END
          )::text AS "netAmount"
        FROM "ledger_entry" le
        JOIN "wallet_transaction" wt
          ON wt."wallet_transaction_id" = le."wallet_transaction_id"
        WHERE (wt."payment_id" = $1 OR wt."hold_id" = $3)
          AND le."wallet_id" = $2
        GROUP BY le."balance_bucket"
      `,
      [paymentId, customer.walletId, hold.holdId],
    );

    expect(savedHold.holdStatus).toBe('RELEASED');
    expect(balance.available.eq('500.00')).toBe(true);
    expect(balance.held.isZero()).toBe(true);
    expect(ledgerTotals).toHaveLength(2);
    expect(ledgerTotals.every((row) => new Decimal(row.netAmount).isZero())).toBe(
      true,
    );
  });

  it('allows exactly one of two concurrent 352.50 holds against 500.00 on PostgreSQL', async () => {
    const billable = await createBillerService();
    const feeRuleId = await createFixedFeeRule(billable.billerServiceId);
    const customer = await createWallet();
    await walletService.topUp(
      customer.walletId,
      '500.00',
      `topup-${randomUUID()}`,
      TopUpMethod.CARD_SIMULATED,
    );
    const paymentIds = await Promise.all(
      [1, 2].map(() =>
        createPayment({
          customerUserId: customer.userId,
          walletId: customer.walletId,
          billerServiceId: billable.billerServiceId,
          feeRuleId,
          billAmount: '350.00',
          serviceFee: '2.50',
        }),
      ),
    );

    const results = await Promise.allSettled(
      paymentIds.map((paymentId) =>
        walletService.hold(
          paymentId,
          '352.50',
          `hold-${randomUUID()}`,
        ),
      ),
    );
    const fulfilled = results.filter(
      (result) => result.status === 'fulfilled',
    );
    const rejected = results.filter(
      (result): result is PromiseRejectedResult =>
        result.status === 'rejected',
    );
    const balance = await walletService.getBalance(customer.walletId);

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(InsufficientFundsException);
    expect(balance.available.eq('147.50')).toBe(true);
    expect(balance.held.eq('352.50')).toBe(true);
    expect(balance.available.isNegative()).toBe(false);
    expect(balance.held.isNegative()).toBe(false);
  });

  it('waives the fee on both promotion boundary dates but not the following day', async () => {
    const billable = await createBillerService();
    await createFixedFeeRule(billable.billerServiceId);
    const startsAt = new Date('2026-12-17T00:00:00.000Z');
    const endsAt = new Date('2026-12-18T23:59:59.999Z');
    await database.query(
      `
        INSERT INTO "promotion" (
          "biller_id",
          "promotion_name",
          "starts_at",
          "ends_at"
        )
        VALUES ($1, $2, $3, $4)
      `,
      [billable.billerId, `Promo ${randomUUID()}`, startsAt, endsAt],
    );

    await expect(
      feeCalculator.quote(
        billable.billerServiceId,
        '10.00',
        startsAt,
      ),
    ).resolves.toMatchObject({ fee: '0.00' });
    await expect(
      feeCalculator.quote(
        billable.billerServiceId,
        '10.00',
        endsAt,
      ),
    ).resolves.toMatchObject({ fee: '0.00' });
    await expect(
      feeCalculator.quote(
        billable.billerServiceId,
        '10.00',
        new Date('2026-12-19T00:00:00.000Z'),
      ),
    ).resolves.toMatchObject({ fee: '2.50' });
  });

  it('quotes a new biller after inserting only its fee_rule row', async () => {
    const billerService = await createBillerService();
    await createFixedFeeRule(
      billerService.billerServiceId,
      '7.25',
    );

    await expect(
      feeCalculator.quote(
        billerService.billerServiceId,
        '10.00',
        new Date('2026-12-17T12:00:00.000Z'),
      ),
    ).resolves.toMatchObject({
      amount: '10.00',
      fee: '7.25',
      total: '17.25',
    });
  });

  it('calculates the seeded 40 percent commission for an eligible agent payment', async () => {
    const billable = await createBillerService();
    const feeRuleId = await createFixedFeeRule(billable.billerServiceId);
    const customer = await createWallet();
    const agent = await createWallet('AGENT');
    const paymentId = await createPayment({
      customerUserId: customer.userId,
      walletId: customer.walletId,
      agentUserId: agent.userId,
      billerServiceId: billable.billerServiceId,
      feeRuleId,
      billAmount: '10.00',
      serviceFee: '2.50',
      paymentState: 'COMPLETED',
      completedAt: new Date('2026-12-17T12:00:00.000Z'),
    });

    const calculation = await commissionService.calculateForPayment(
      paymentId,
      new Decimal('2.50'),
      new Date('2026-12-17T12:00:00.000Z'),
      database.manager,
    );

    expect(calculation?.commissionRate.eq('40')).toBe(true);
    expect(calculation?.commissionAmount.eq('1.00')).toBe(true);
  });

  it('sums only completed payments within the requested UTC day', async () => {
    const billable = await createBillerService();
    const feeRuleId = await createFixedFeeRule(billable.billerServiceId);
    const customer = await createWallet();
    await Promise.all(
      [
        { amount: '100.00', state: 'COMPLETED', at: '2026-12-17T00:00:00.000Z' },
        { amount: '25.50', state: 'COMPLETED', at: '2026-12-17T23:59:59.999Z' },
        { amount: '200.00', state: 'FAILED', at: '2026-12-17T12:00:00.000Z' },
        { amount: '300.00', state: 'COMPLETED', at: '2026-12-16T23:59:59.999Z' },
        { amount: '400.00', state: 'COMPLETED', at: '2026-12-18T00:00:00.000Z' },
      ].map(({ amount, state, at }) =>
        createPayment({
          customerUserId: customer.userId,
          walletId: customer.walletId,
          billerServiceId: billable.billerServiceId,
          feeRuleId,
          billAmount: amount,
          serviceFee: '0.00',
          paymentState: state,
          completedAt: new Date(at),
        }),
      ),
    );

    const total = await walletService.getDailyPaidTotal(
      customer.walletId,
      new Date('2026-12-17T12:00:00.000Z'),
    );

    expect(total.eq('125.50')).toBe(true);
  });

  it('seeds BASIC and VERIFIED payment limits without applying the fraud check', async () => {
    const rows = await database.query<
      {
        levelName: string;
        minimumPayment: string;
        maximumPayment: string;
        dailyLimit: string;
      }[]
    >(
      `
        SELECT
          vl."level_name" AS "levelName",
          plc."minimum_payment" AS "minimumPayment",
          plc."maximum_payment" AS "maximumPayment",
          plc."daily_limit" AS "dailyLimit"
        FROM "payment_limit_config" plc
        JOIN "verification_level" vl
          ON vl."verification_level_id" = plc."verification_level_id"
        WHERE plc."effective_from" <= TIMESTAMP '2026-12-17 00:00:00'
          AND (
            plc."effective_to" IS NULL
            OR plc."effective_to" >= TIMESTAMP '2026-12-17 00:00:00'
          )
        ORDER BY vl."level_name"
      `,
    );

    expect(rows).toEqual([
      {
        levelName: 'BASIC',
        minimumPayment: '5.00',
        maximumPayment: '10000.00',
        dailyLimit: '5000.00',
      },
      {
        levelName: 'VERIFIED',
        minimumPayment: '5.00',
        maximumPayment: '10000.00',
        dailyLimit: '30000.00',
      },
    ]);
  });
});