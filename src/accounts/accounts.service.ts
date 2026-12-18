import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import bcrypt from 'bcrypt';
import { DataSource, QueryFailedError } from 'typeorm';
import { RegisterAccountDto } from './dto/register-account.dto';
import { UserAccount, UserRole } from './entities/user-account.entity';
import {
  VerificationLevel,
  VerificationLevelName,
} from './entities/verification-level.entity';
import { Wallet } from '../wallet/entities/wallet.entity';

const BCRYPT_SALT_ROUNDS = 12;
const ACTIVE_ACCOUNT_STATUS = 'ACTIVE';

export enum AccountPermission {
  CREATE_AGENT_ACCOUNT = 'CREATE_AGENT_ACCOUNT',
  VERIFY_ACCOUNTS = 'VERIFY_ACCOUNTS',
}

export interface AccountActor {
  userId: string;
  permissions: readonly AccountPermission[];
}

export interface AccountIdentity {
  userId: string;
  role: UserRole;
  fullName: string;
  email: string;
  phone: string;
  accountStatus: string;
  verificationLevel: VerificationLevelName;
}

export interface RegisteredAccount extends AccountIdentity {
  walletId: string;
  currencyCode: string;
}

@Injectable()
export class AccountsService {
  constructor(@Inject(DataSource) private readonly dataSource: DataSource) {}

  async register(
    input: RegisterAccountDto,
    actor?: AccountActor,
  ): Promise<RegisteredAccount> {
    const role = input.role ?? UserRole.CUSTOMER;
    if (role === UserRole.AGENT) {
      this.requirePermission(actor, AccountPermission.CREATE_AGENT_ACCOUNT);
    }
    if (Buffer.byteLength(input.password, 'utf8') > 72) {
      throw new BadRequestException('Password must not exceed 72 UTF-8 bytes');
    }

    const email = input.email.trim().toLowerCase();
    const phone = input.phone.trim();
    const currencyCode = input.currencyCode.trim().toUpperCase();
    const passwordHash = await bcrypt.hash(
      input.password,
      BCRYPT_SALT_ROUNDS,
    );

    try {
      return await this.dataSource.transaction(async (manager) => {
        const accountRepository = manager.getRepository(UserAccount);
        const existingAccount = await accountRepository.findOne({
          where: [{ email }, { phone }],
        });
        if (existingAccount) {
          throw new ConflictException(
            'An account with this email or phone already exists',
          );
        }

        const verificationRepository =
          manager.getRepository(VerificationLevel);
        const basicLevel = await verificationRepository.findOneBy({
          levelName: VerificationLevelName.BASIC,
        });
        if (!basicLevel) {
          throw new InternalServerErrorException(
            'BASIC verification level is not configured',
          );
        }

        const account = await accountRepository.save(
          accountRepository.create({
            verificationLevelId: basicLevel.verificationLevelId,
            verificationLevel: basicLevel,
            role,
            fullName: input.fullName.trim(),
            email,
            phone,
            passwordHash,
            accountStatus: ACTIVE_ACCOUNT_STATUS,
          }),
        );
        const walletRepository = manager.getRepository(Wallet);
        const wallet = await walletRepository.save(
          walletRepository.create({
            ownerUserId: account.userId,
            owner: account,
            currencyCode,
          }),
        );

        return {
          userId: account.userId,
          role: account.role,
          fullName: account.fullName,
          email: account.email,
          phone: account.phone,
          accountStatus: account.accountStatus,
          verificationLevel: basicLevel.levelName,
          walletId: wallet.walletId,
          currencyCode: wallet.currencyCode,
        };
      });
    } catch (error) {
      if (isUniqueConstraintViolation(error)) {
        throw new ConflictException(
          'An account with this email or phone already exists',
        );
      }
      throw error;
    }
  }

  async upgradeToVerified(
    userId: string,
    actor: AccountActor | undefined,
  ): Promise<AccountIdentity> {
    this.requirePermission(actor, AccountPermission.VERIFY_ACCOUNTS);
    if (!userId) {
      throw new BadRequestException('userId is required');
    }

    return this.dataSource.transaction(async (manager) => {
      const accountRepository = manager.getRepository(UserAccount);
      const account = await accountRepository.findOne({
        where: { userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!account) {
        throw new NotFoundException('Account not found');
      }

      const verifiedLevel = await manager
        .getRepository(VerificationLevel)
        .findOneBy({ levelName: VerificationLevelName.VERIFIED });
      if (!verifiedLevel) {
        throw new InternalServerErrorException(
          'VERIFIED verification level is not configured',
        );
      }

      if (account.verificationLevelId !== verifiedLevel.verificationLevelId) {
        account.verificationLevelId = verifiedLevel.verificationLevelId;
        account.verificationLevel = verifiedLevel;
        await accountRepository.save(account);
      }

      return {
        userId: account.userId,
        role: account.role,
        fullName: account.fullName,
        email: account.email,
        phone: account.phone,
        accountStatus: account.accountStatus,
        verificationLevel: verifiedLevel.levelName,
      };
    });
  }

  private requirePermission(
    actor: AccountActor | undefined,
    permission: AccountPermission,
  ): void {
    // Actor permissions must come from trusted authentication, never request data.
    if (!actor?.userId || !actor.permissions?.includes(permission)) {
      throw new ForbiddenException('The actor is not authorized for this action');
    }
  }
}

function isUniqueConstraintViolation(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }
  const driverError: unknown = error.driverError;
  return (
    typeof driverError === 'object' &&
    driverError !== null &&
    'code' in driverError &&
    driverError.code === '23505'
  );
}
