import {
  ExecutionContext,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { AccountsController } from '../src/accounts/accounts.controller';
import { AdminApiKeyGuard } from '../src/accounts/admin-api-key.guard';
import { WalletController } from '../src/wallet/wallet.controller';

describe('AdminApiKeyGuard', () => {
  const previousKey = process.env.ADMIN_API_KEY;

  afterEach(() => {
    if (previousKey === undefined) {
      delete process.env.ADMIN_API_KEY;
    } else {
      process.env.ADMIN_API_KEY = previousKey;
    }
  });

  const contextWithKey = (key?: string): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({
          headers: key ? { 'x-admin-key': key } : {},
        }),
      }),
    }) as unknown as ExecutionContext;

  it('allows a request with the configured admin API key', () => {
    process.env.ADMIN_API_KEY = 'test-admin-key';

    expect(new AdminApiKeyGuard().canActivate(contextWithKey('test-admin-key'))).toBe(
      true,
    );
  });

  it('rejects a missing or incorrect admin API key', () => {
    process.env.ADMIN_API_KEY = 'test-admin-key';
    const guard = new AdminApiKeyGuard();

    expect(() => guard.canActivate(contextWithKey())).toThrow(
      UnauthorizedException,
    );
    expect(() => guard.canActivate(contextWithKey('wrong-key'))).toThrow(
      UnauthorizedException,
    );
  });

  it('fails closed when the admin API key is not configured', () => {
    delete process.env.ADMIN_API_KEY;

    expect(() => new AdminApiKeyGuard().canActivate(contextWithKey('any-key'))).toThrow(
      InternalServerErrorException,
    );
  });

  it('protects both agent creation and verification routes', () => {
    expect(
      Reflect.getMetadata(
        GUARDS_METADATA,
        AccountsController.prototype.createAgent,
      ),
    ).toContain(AdminApiKeyGuard);
    expect(
      Reflect.getMetadata(GUARDS_METADATA, AccountsController.prototype.verify),
    ).toContain(AdminApiKeyGuard);
  });

  it('protects the Task 6 account and wallet admin routes', () => {
    const handlers = [
      AccountsController.prototype.block,
      AccountsController.prototype.unblock,
      WalletController.prototype.getDailyPaidTotal,
      WalletController.prototype.approveRefund,
      WalletController.prototype.rejectRefund,
    ];

    for (const handler of handlers) {
      expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toContain(
        AdminApiKeyGuard,
      );
    }
  });
});
