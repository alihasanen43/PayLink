import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { UserAccount } from '../accounts/entities/user-account.entity';
import { AccountBlock } from '../accounts/entities/account-block.entity';
import { VerificationLevel } from '../accounts/entities/verification-level.entity';
import { AuditLog } from '../audit/audit-log.entity';
import { Commission } from '../fees/entities/commission.entity';
import { CommissionRule } from '../fees/entities/commission-rule.entity';
import { LedgerEntry } from '../wallet/entities/ledger-entry.entity';
import { ClearingAccount } from '../wallet/entities/clearing-account.entity';
import { PayLinkRevenueAccount } from '../wallet/entities/paylink-revenue-account.entity';
import { TopUp } from '../wallet/entities/top-up.entity';
import { Wallet } from '../wallet/entities/wallet.entity';
import { WalletHold } from '../wallet/entities/wallet-hold.entity';
import { WalletTransaction } from '../wallet/entities/wallet-transaction.entity';
import { Biller } from '../biller-catalog/entities/biller.entity';
import { Service } from '../biller-catalog/entities/service.entity';
import { BillerService } from '../biller-catalog/entities/biller-service.entity';
import { ServiceInputField } from '../biller-catalog/entities/service-input-field.entity';
import { CreateServiceInputFieldTable1797521100000 } from './migrations/1797521100000-create-service-input-field-table';
import { SeedFinancialConfiguration1797521200000 } from './migrations/1797521200000-seed-financial-configuration';
import { CreateAccountBlockTable1797521300000 } from './migrations/1797521300000-create-account-block-table';
import { CreateEventsNotificationsReconciliation1797521200000 } from './migrations/1797521200000-create-events-notifications-reconciliation';
import { CreatePaymentProcessingTables1797521300000 } from './migrations/1797521300000-create-payment-processing-tables';
import { AddWalletIdempotencyAndClearingAccounts1734451200000 } from './migrations/1734451200000-add-wallet-idempotency-and-clearing-accounts';
import { CreateWalletDatabaseFoundation1734451100000 } from './migrations/1734451100000-create-wallet-database-foundation';
import { AddTopUpAuditAndMoneyPrecision1797520800000 } from './migrations/1797520800000-add-top-up-audit-and-money-precision';
import { CreateCommissionTables1797520900000 } from './migrations/1797520900000-create-commission-tables';
import { CreateFeeConfigurationTables1797521000000 } from './migrations/1797521000000-create-fee-configuration-tables';

const dataSource = new DataSource({
  type: 'postgres',
  ...(process.env.DATABASE_URL
    ? { url: process.env.DATABASE_URL }
    : {
        host: process.env.DB_HOST ?? 'localhost',
        port: Number(process.env.DB_PORT ?? 5432),
        username: process.env.DB_USERNAME ?? process.env.POSTGRES_USER ?? 'paylink',
        password: process.env.DB_PASSWORD ?? process.env.POSTGRES_PASSWORD ?? '',
        database: process.env.DB_NAME ?? process.env.POSTGRES_DB ?? 'paylink',
      }),
  entities: [
    UserAccount,
    AccountBlock,
    VerificationLevel,
    AuditLog,
    Biller,
    BillerService,
    Service,
    ServiceInputField,
    Commission,
    CommissionRule,
    Wallet,
    WalletHold,
    WalletTransaction,
    LedgerEntry,
    ClearingAccount,
    PayLinkRevenueAccount,
    TopUp,
  ],
  // Keep this explicit list: each committed migration is intentionally
  // registered here, so the CLI and application use the same migration set.
  migrations: [
    CreateWalletDatabaseFoundation1734451100000,
    AddWalletIdempotencyAndClearingAccounts1734451200000,
    AddTopUpAuditAndMoneyPrecision1797520800000,
    CreateCommissionTables1797520900000,
    CreateFeeConfigurationTables1797521000000,
    CreateServiceInputFieldTable1797521100000,
    SeedFinancialConfiguration1797521200000,
    CreateAccountBlockTable1797521300000,
    CreateEventsNotificationsReconciliation1797521200000,
    CreatePaymentProcessingTables1797521300000,
  ],
  synchronize: false,
});

export default dataSource;
