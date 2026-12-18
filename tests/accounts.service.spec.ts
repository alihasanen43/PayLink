import 'reflect-metadata';
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import bcrypt from 'bcrypt';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  DataSource,
  EntityManager,
  EntityTarget,
  FindOneOptions,
  Repository,
} from 'typeorm';
import { AccountsService, AccountPermission } from '../src/accounts/accounts.service';
import { RegisterAccountDto } from '../src/accounts/dto/register-account.dto';
import {
  UserAccount,
  UserRole,
} from '../src/accounts/entities/user-account.entity';
import {
  VerificationLevel,
  VerificationLevelName,
} from '../src/accounts/entities/verification-level.entity';
import { Wallet } from '../src/wallet/entities/wallet.entity';

describe('AccountsService', () => {
  let service: AccountsService;
  let dataSource: DataSource;
  let accounts: UserAccount[];
  let wallets: Wallet[];
  let transaction: jest.Mock;
  let accountRepository: {
    create: jest.Mock;
    findOne: jest.Mock;
    save: jest.Mock;
  };
  let verificationRepository: {
    findOneBy: jest.Mock;
  };
  let walletRepository: {
    create: jest.Mock;
    save: jest.Mock;
  };

  const basicLevel = Object.assign(new VerificationLevel(), {
    verificationLevelId: 1,
    levelName: VerificationLevelName.BASIC,
  });
  const verifiedLevel = Object.assign(new VerificationLevel(), {
    verificationLevelId: 2,
    levelName: VerificationLevelName.VERIFIED,
  });

  const registration = (
    overrides: Partial<RegisterAccountDto> = {},
  ): RegisterAccountDto =>
    Object.assign(new RegisterAccountDto(), {
      fullName: 'Example Customer',
      email: 'customer@example.test',
      phone: '+15555550123',
      password: 'secure-password-123',
      currencyCode: 'EGP',
      ...overrides,
    });

  beforeEach(() => {
    accounts = [];
    wallets = [];

    accountRepository = {
      create: jest.fn((values: Partial<UserAccount>) =>
        Object.assign(new UserAccount(), values),
      ),
      findOne: jest.fn(async (options: FindOneOptions<UserAccount>) => {
        const conditions = Array.isArray(options.where)
          ? options.where
          : options.where
            ? [options.where]
            : [];
        return (
          accounts.find((account) =>
            conditions.some(
              (condition) =>
                (typeof condition.email === 'string' &&
                  account.email === condition.email) ||
                (typeof condition.phone === 'string' &&
                  account.phone === condition.phone) ||
                (typeof condition.userId === 'string' &&
                  account.userId === condition.userId),
            ),
          ) ?? null
        );
      }),
      save: jest.fn(async (account: UserAccount) => {
        if (!account.userId) {
          account.userId = `user-${accounts.length + 1}`;
          accounts.push(account);
          return account;
        }
        const accountIndex = accounts.findIndex(
          (existing) => existing.userId === account.userId,
        );
        if (accountIndex >= 0) {
          accounts[accountIndex] = account;
        }
        return account;
      }),
    };

    verificationRepository = {
      findOneBy: jest.fn(async (where: Partial<VerificationLevel>) =>
        [basicLevel, verifiedLevel].find(
          (level) => level.levelName === where.levelName,
        ) ?? null,
      ),
    };

    walletRepository = {
      create: jest.fn((values: Partial<Wallet>) =>
        Object.assign(new Wallet(), values),
      ),
      save: jest.fn(async (wallet: Wallet) => {
        wallet.walletId = `wallet-${wallets.length + 1}`;
        wallets.push(wallet);
        return wallet;
      }),
    };

    const repositoryFor = (entity: EntityTarget<unknown>) => {
      if (entity === UserAccount) {
        return accountRepository as unknown as Repository<UserAccount>;
      }
      if (entity === VerificationLevel) {
        return verificationRepository as unknown as Repository<VerificationLevel>;
      }
      if (entity === Wallet) {
        return walletRepository as unknown as Repository<Wallet>;
      }
      throw new Error('Unexpected repository');
    };

    const manager = {
      getRepository: repositoryFor,
    } as unknown as EntityManager;
    transaction = jest.fn(
      async <T>(callback: (manager: EntityManager) => Promise<T>) =>
        callback(manager),
    );
    dataSource = { transaction } as unknown as DataSource;
    service = new AccountsService(dataSource);
  });

  it('registers a CUSTOMER at BASIC level and initializes a wallet atomically', async () => {
    const result = await service.register(registration());
    const savedAccount = accounts[0];

    expect(result).toMatchObject({
      userId: 'user-1',
      role: UserRole.CUSTOMER,
      verificationLevel: VerificationLevelName.BASIC,
      walletId: 'wallet-1',
      currencyCode: 'EGP',
    });
    expect(result).not.toHaveProperty('passwordHash');
    expect(savedAccount.passwordHash).not.toBe('secure-password-123');
    await expect(
      bcrypt.compare('secure-password-123', savedAccount.passwordHash),
    ).resolves.toBe(true);
    expect(wallets[0].ownerUserId).toBe(savedAccount.userId);
    expect(transaction).toHaveBeenCalledTimes(1);
  });

  it('normalizes identity fields before persistence', async () => {
    await service.register(
      registration({
        fullName: ' Example Customer ',
        email: ' CUSTOMER@EXAMPLE.TEST ',
        phone: ' +15555550123 ',
        currencyCode: ' egp ',
      }),
    );

    expect(accounts[0]).toMatchObject({
      fullName: 'Example Customer',
      email: 'customer@example.test',
      phone: '+15555550123',
    });
    expect(wallets[0].currencyCode).toBe('EGP');
  });

  it('rejects duplicate email or phone registrations', async () => {
    await service.register(registration());

    await expect(
      service.register(
        registration({ email: 'customer@example.test', phone: '+15555550124' }),
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      service.register(
        registration({ email: 'other@example.test', phone: '+15555550123' }),
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(wallets).toHaveLength(1);
  });

  it('rejects oversized UTF-8 passwords before hashing', async () => {
    await expect(
      service.register(registration({ password: 'é'.repeat(37) })),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('requires trusted permission to create an AGENT account', async () => {
    await expect(
      service.register(registration({ role: UserRole.AGENT })),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction).not.toHaveBeenCalled();

    const result = await service.register(
      registration({ role: UserRole.AGENT }),
      {
        userId: 'verifier-1',
        permissions: [AccountPermission.CREATE_AGENT_ACCOUNT],
      },
    );

    expect(result.role).toBe(UserRole.AGENT);
    expect(result.verificationLevel).toBe(VerificationLevelName.BASIC);
    expect(wallets).toHaveLength(1);
  });

  it('rejects unauthorized verified-level upgrades without opening a transaction', async () => {
    await expect(
      service.upgradeToVerified('user-1', {
        userId: 'agent-1',
        permissions: [AccountPermission.CREATE_AGENT_ACCOUNT],
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('promotes an account only for an authorized verifier', async () => {
    const account = await service.register(registration());
    const result = await service.upgradeToVerified(account.userId, {
      userId: 'verifier-1',
      permissions: [AccountPermission.VERIFY_ACCOUNTS],
    });

    expect(result.verificationLevel).toBe(VerificationLevelName.VERIFIED);
    expect(accounts[0].verificationLevelId).toBe(
      verifiedLevel.verificationLevelId,
    );
  });

  it('validates registration input fields', async () => {
    const dto = plainToInstance(RegisterAccountDto, {
      fullName: '  ',
      email: 'not-an-email',
      phone: 'abc',
      password: 'short',
      role: 'ADMIN',
      currencyCode: 'EGP1',
    });
    const errors = await validate(dto);

    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining([
        'fullName',
        'email',
        'phone',
        'password',
        'role',
        'currencyCode',
      ]),
    );
  });
});
