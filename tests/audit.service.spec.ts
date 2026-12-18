import 'reflect-metadata';
import { DataSource, EntityManager } from 'typeorm';
import { AuditLog } from '../src/audit/audit-log.entity';
import { AuditService } from '../src/audit/audit.service';

describe('AuditService', () => {
  it('persists the audit log using the wallet transaction manager', async () => {
    const auditLog = { auditLogId: 'audit-1' } as AuditLog;
    const repository = {
      create: jest.fn((value) => value),
      save: jest.fn(async () => auditLog),
    };
    const manager = {
      getRepository: jest.fn(() => repository),
    } as unknown as EntityManager;
    const dataSource = {
      transaction: jest.fn(),
    } as unknown as DataSource;
    const service = new AuditService(dataSource);

    await expect(
      service.record(
        { type: 'SYSTEM', identifier: 'wallet-service' },
        'WALLET_TOP_UP',
        'Card top-up',
        'transaction-1',
        manager,
      ),
    ).resolves.toBe(auditLog);

    expect(manager.getRepository).toHaveBeenCalledWith(AuditLog);
    expect(repository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        walletTransactionId: 'transaction-1',
        actionType: 'WALLET_TOP_UP',
        reason: 'Card top-up',
      }),
    );
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('persists account audit records without a wallet transaction', async () => {
    const repository = {
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => value),
    };
    const manager = {
      getRepository: jest.fn(() => repository),
    } as unknown as EntityManager;
    const service = new AuditService({} as DataSource);

    await service.record(
      { type: 'ADMIN_API_KEY', identifier: 'configured-admin-api-key' },
      'ACCOUNT_BLOCKED',
      'compliance review',
      null,
      manager,
      { type: 'USER_ACCOUNT', id: 'user-1' },
    );

    expect(repository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        walletTransactionId: null,
        targetType: 'USER_ACCOUNT',
        targetId: 'user-1',
        actionType: 'ACCOUNT_BLOCKED',
      }),
    );
  });
});
