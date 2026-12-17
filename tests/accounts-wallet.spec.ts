import 'reflect-metadata';
import { DataSource, EntityTarget, getMetadataArgsStorage } from 'typeorm';
import { AuditLog } from '../src/audit/audit-log.entity';
import { UserAccount, UserRole } from '../src/accounts/entities/user-account.entity';
import {
  VerificationLevel,
  VerificationLevelName,
} from '../src/accounts/entities/verification-level.entity';
import { ClearingAccount } from '../src/wallet/entities/clearing-account.entity';
import { LedgerEntry } from '../src/wallet/entities/ledger-entry.entity';
import { PayLinkRevenueAccount } from '../src/wallet/entities/paylink-revenue-account.entity';
import { TopUp } from '../src/wallet/entities/top-up.entity';
import { Wallet } from '../src/wallet/entities/wallet.entity';
import { WalletHold } from '../src/wallet/entities/wallet-hold.entity';
import { WalletTransaction } from '../src/wallet/entities/wallet-transaction.entity';

describe('account and wallet entity metadata', () => {
  it('builds TypeORM metadata for every requested entity', async () => {
    const dataSource = new DataSource({
      type: 'postgres',
      entities: [
        UserAccount,
        VerificationLevel,
        Wallet,
        WalletHold,
        WalletTransaction,
        LedgerEntry,
        ClearingAccount,
        PayLinkRevenueAccount,
        TopUp,
        AuditLog,
      ],
    });
    const buildMetadatas = Reflect.get(dataSource, 'buildMetadatas') as () => Promise<void>;
    await buildMetadatas.call(dataSource);

    expect(dataSource.entityMetadatas).toHaveLength(10);
  });

  const columnsFor = (target: EntityTarget<unknown>) =>
    getMetadataArgsStorage()
      .columns.filter((column) => column.target === target)
      .map((column) => column.options.name);

  it('supports the required roles and verification levels', () => {
    expect(Object.values(UserRole)).toEqual(['CUSTOMER', 'AGENT']);
    expect(Object.values(VerificationLevelName)).toEqual(['BASIC', 'VERIFIED']);
    expect(
      getMetadataArgsStorage().tables.find(
        (table) => table.target === VerificationLevel,
      )?.name,
    ).toBe('verification_level');
  });

  it('maps account identity fields and unique email and phone', () => {
    const columns = getMetadataArgsStorage().columns.filter(
      (column) => column.target === UserAccount,
    );
    expect(columnsFor(UserAccount)).toEqual(
      expect.arrayContaining([
        'user_id',
        'verification_level_id',
        'role',
        'full_name',
        'email',
        'phone',
        'password_hash',
        'account_status',
        'created_at',
      ]),
    );
    expect(columns.find((column) => column.options.name === 'email')?.options.unique)
      .toBe(true);
    expect(columns.find((column) => column.options.name === 'phone')?.options.unique)
      .toBe(true);
    expect(
      getMetadataArgsStorage().relations.some(
        (relation) =>
          relation.target === UserAccount && relation.propertyName === 'verificationLevel',
      ),
    ).toBe(true);
  });

  it('maps wallet-related entities to ERD table and column names', () => {
    const tables = getMetadataArgsStorage().tables;
    expect(tables.find((table) => table.target === Wallet)?.name).toBe('wallet');
    expect(tables.find((table) => table.target === WalletHold)?.name).toBe('wallet_hold');
    expect(tables.find((table) => table.target === WalletTransaction)?.name).toBe(
      'wallet_transaction',
    );
    expect(tables.find((table) => table.target === LedgerEntry)?.name).toBe(
      'ledger_entry',
    );
    expect(tables.find((table) => table.target === TopUp)?.name).toBe('top_up');
    expect(tables.find((table) => table.target === AuditLog)?.name).toBe(
      'audit_log',
    );
    expect(columnsFor(Wallet)).toEqual(
      expect.arrayContaining(['wallet_id', 'owner_user_id', 'currency_code', 'created_at']),
    );
    expect(columnsFor(WalletHold)).toEqual(
      expect.arrayContaining([
        'hold_id',
        'payment_id',
        'wallet_id',
        'amount',
        'hold_status',
        'finalized_at',
        'released_at',
      ]),
    );
    expect(columnsFor(WalletTransaction)).toEqual(
      expect.arrayContaining([
        'wallet_transaction_id',
        'payment_id',
        'hold_id',
        'top_up_id',
        'commission_id',
        'refund_request_id',
        'operation_type',
        'amount',
        'operation_key',
        'created_at',
      ]),
    );
    expect(columnsFor(LedgerEntry)).toEqual(
      expect.arrayContaining([
        'ledger_entry_id',
        'wallet_transaction_id',
        'wallet_id',
        'revenue_account_id',
        'clearing_account_id',
        'balance_bucket',
        'direction',
        'amount',
        'currency_code',
        'created_at',
        'description',
      ]),
    );
    expect(columnsFor(TopUp)).toEqual(
      expect.arrayContaining([
        'top_up_id',
        'wallet_id',
        'initiated_by_user_id',
        'top_up_method',
        'amount',
        'top_up_status',
        'external_reference',
        'created_at',
        'completed_at',
      ]),
    );
    const topUpAmount = getMetadataArgsStorage().columns.find(
      (column) => column.target === TopUp && column.options.name === 'amount',
    );
    expect(topUpAmount?.options.precision).toBe(18);
    expect(topUpAmount?.options.scale).toBe(2);
  });
});
