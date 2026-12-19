import { randomUUID } from 'crypto';
import Decimal from 'decimal.js';
import { DataSource } from 'typeorm';
import { AuditService } from '../../src/audit/audit.service';
import { CommissionService } from '../../src/fees/commission.service';
import { FeeCalculatorService } from '../../src/fees/fee-calculator.service';
import { FeeStrategyRegistry } from '../../src/fees/fee-strategy.registry';
import { FixedFeeStrategy } from '../../src/fees/strategies/fixed-fee.strategy';
import { PercentageFeeStrategy } from '../../src/fees/strategies/percentage-fee.strategy';
import { TieredFeeStrategy } from '../../src/fees/strategies/tiered-fee.strategy';
import { BillerCode } from '../../src/biller-integration/dto/biller-code.enum';
import type { BillerInquiryRequest, BillerInquiryResult } from '../../src/biller-integration/dto/biller-inquiry.dto';
import type { BillerPaymentRequest, BillerPaymentResult } from '../../src/biller-integration/dto/biller-payment.dto';
import { LedgerService } from '../../src/wallet/ledger.service';
import { TopUpMethod } from '../../src/wallet/entities/top-up.entity';
import { WalletService } from '../../src/wallet/wallet.service';
import { BillerGateway } from '../../src/payment-processing/ports';
import { loadPaymentRules, PaymentRules } from '../../src/payment-processing/config/payment-rules.config';

/**
 * Payment integration tests require PostgreSQL. The package test runner provisions
 * a temporary PostgreSQL 16 container when TEST_DATABASE_URL is not supplied.
 * Fail fast if someone bypasses that runner; never report integration suites as
 * skipped and accidentally get a misleading green test run.
 */
export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
if (!TEST_DATABASE_URL) {
  throw new Error(
    'TEST_DATABASE_URL is required for Payment Processing integration tests. Run npm test (which provisions PostgreSQL with Docker) or set TEST_DATABASE_URL to a PostgreSQL test database.',
  );
}
export const describeDb: typeof describe = describe;

export type BillerBehaviour = (
  request: BillerPaymentRequest,
  calls: number,
) => Promise<BillerPaymentResult>;

export class FakeBillers implements BillerGateway {
  readonly calls: Array<{ code: BillerCode; request: BillerPaymentRequest }> = [];
  private readonly behaviours = new Map<BillerCode, BillerBehaviour>();

  on(code: BillerCode, behaviour: BillerBehaviour): this {
    this.behaviours.set(code, behaviour);
    return this;
  }

  readonly inquiries: Array<{ code: BillerCode; request: BillerInquiryRequest }> = [];
  inquiryResult: BillerInquiryResult = { status: 'SUCCESS', billAmountEgp: '350.00' };

  async inquire(code: BillerCode, request: BillerInquiryRequest): Promise<BillerInquiryResult> {
    this.inquiries.push({ code, request });
    return this.inquiryResult;
  }

  async pay(code: BillerCode, request: BillerPaymentRequest): Promise<BillerPaymentResult> {
    this.calls.push({ code, request });
    const behaviour = this.behaviours.get(code);
    if (!behaviour) throw new Error(`No fake behaviour for ${code}`);
    return behaviour(request, this.calls.filter((c) => c.code === code).length);
  }
}

export const paidImmediately: BillerBehaviour = async (request) => ({
  status: 'SUCCESS',
  externalPaymentReference: `EXT-${request.paymentReference}`,
});

export interface Harness {
  dataSource: DataSource;
  wallet: WalletService;
  fees: FeeCalculatorService;
  rules: PaymentRules;
  billers: FakeBillers;
  services: Record<'electro' | 'aqua' | 'topup', string>;
  createCustomer(opts?: { level?: 'BASIC' | 'VERIFIED'; role?: 'CUSTOMER' | 'AGENT'; balance?: string }): Promise<{ userId: string; walletId: string }>;
  balance(walletId: string): Promise<{ available: string; held: string }>;
  stateOf(paymentId: string): Promise<string>;
  close(): Promise<void>;
}

async function adminRun(sql: string): Promise<void> {
  const admin = new DataSource({ type: 'postgres', url: TEST_DATABASE_URL });
  await admin.initialize();
  try {
    await admin.query(sql);
  } finally {
    await admin.destroy();
  }
}

async function createDatabase(): Promise<{ url: string; drop: () => Promise<void> }> {
  const name = `paylink_it_${process.pid}_${randomUUID().slice(0, 8)}`;
  await adminRun(`CREATE DATABASE "${name}"`);
  const url = new URL(TEST_DATABASE_URL!);
  url.pathname = `/${name}`;
  return { url: url.toString(), drop: () => adminRun(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`) };
}

export async function createHarness(rulesOverride: Record<string, string> = {}): Promise<Harness> {
  const database = await createDatabase();
  process.env.DATABASE_URL = database.url;
  // Loaded only after DATABASE_URL is set, because the data source reads it at import time.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const dataSource: DataSource = require('../../src/database/data-source').default;
  await dataSource.initialize();
  await dataSource.runMigrations();

  const registry = new FeeStrategyRegistry(
    new FixedFeeStrategy(),
    new PercentageFeeStrategy(),
    new TieredFeeStrategy(),
  );
  const fees = new FeeCalculatorService(dataSource, registry);
  const wallet = new WalletService(
    dataSource,
    new LedgerService(dataSource),
    new AuditService(dataSource),
    new CommissionService(),
  );

  const services = { electro: '', aqua: '', topup: '' };
  const seedBiller = async (name: string, serviceName: string, type: string, code: string) => {
    const [biller] = await dataSource.query(
      `INSERT INTO biller (biller_name, protocol, message_format, integration_version, biller_status)
       VALUES ($1,'HTTP','JSON','v1','ACTIVE') RETURNING biller_id`,
      [name],
    );
    const [service] = await dataSource.query(
      `INSERT INTO service (service_name, service_type, service_status) VALUES ($1,$2,'ACTIVE') RETURNING service_id`,
      [serviceName, type],
    );
    const [bs] = await dataSource.query(
      `INSERT INTO biller_service (biller_id, service_id, external_service_code, supports_inquiry, minimum_amount, maximum_amount, service_status)
       VALUES ($1,$2,$3,true,5,10000,'ACTIVE') RETURNING biller_service_id`,
      [biller.biller_id, service.service_id, code],
    );
    await dataSource.query(
      `INSERT INTO fee_rule (biller_service_id, calculation_type, fixed_fee, effective_from, is_active)
       VALUES ($1, 'FIXED', 2.50, '2020-01-01', true)`,
      [bs.biller_service_id],
    );
    return bs.biller_service_id as string;
  };
  services.electro = await seedBiller('ElectroCo', 'Electricity', 'ELECTRICITY', 'ELEC-1');
  services.aqua = await seedBiller('AquaCo', 'Water', 'WATER', 'WATER-1');
  services.topup = await seedBiller('TopUpNet', 'Mobile top-up', 'MOBILE', 'MOB-1');

  let counter = 0;
  const createCustomer: Harness['createCustomer'] = async (opts = {}) => {
    counter += 1;
    const [user] = await dataSource.query(
      `INSERT INTO user_account (verification_level_id, role, full_name, email, phone, password_hash, account_status)
       VALUES ((SELECT verification_level_id FROM verification_level WHERE level_name=$1),$2,$3,$4,$5,'x','ACTIVE')
       RETURNING user_id`,
      [opts.level ?? 'BASIC', opts.role ?? 'CUSTOMER', `User ${counter}`, `u${counter}@example.com`, `0100000${String(counter).padStart(4, '0')}`],
    );
    const [w] = await dataSource.query(
      `INSERT INTO wallet (owner_user_id, currency_code) VALUES ($1,'EGP') RETURNING wallet_id`,
      [user.user_id],
    );
    if (opts.balance) {
      await wallet.topUp(w.wallet_id, opts.balance, `seed-${randomUUID()}`, TopUpMethod.CARD_SIMULATED);
    }
    return { userId: user.user_id, walletId: w.wallet_id };
  };

  return {
    dataSource,
    wallet,
    fees,
    rules: loadPaymentRules({ BILLER_REQUEST_TIMEOUT_MS: '80', ...rulesOverride }),
    billers: new FakeBillers(),
    services,
    createCustomer,
    async balance(walletId) {
      const b = await wallet.getBalance(walletId);
      return { available: new Decimal(b.available).toFixed(2), held: new Decimal(b.held).toFixed(2) };
    },
    async stateOf(paymentId) {
      const [row] = await dataSource.query(`SELECT payment_state FROM payment WHERE payment_id=$1`, [paymentId]);
      return row.payment_state;
    },
    async close() {
      if (dataSource.isInitialized) await dataSource.destroy();
      await database.drop();
    },
  };
}
