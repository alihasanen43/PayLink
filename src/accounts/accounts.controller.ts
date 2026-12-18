import {
  Body,
  Controller,
  ForbiddenException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  AccountIdentity,
  AccountPermission,
  AccountsService,
  RegisteredAccount,
} from './accounts.service';
import { RegisterAccountDto } from './dto/register-account.dto';
import { UserRole } from './entities/user-account.entity';
import { AdminApiKeyGuard } from './admin-api-key.guard';

const ADMIN_API_ACTOR = {
  userId: 'admin-api-key',
  permissions: [
    AccountPermission.CREATE_AGENT_ACCOUNT,
    AccountPermission.VERIFY_ACCOUNTS,
  ],
} as const;

@ApiTags('accounts')
@Controller('accounts')
@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
export class AccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Post('register')
  @ApiOperation({ summary: 'Register a BASIC account and initialize its wallet' })
  @ApiCreatedResponse({
    schema: {
      example: {
        userId: 'uuid',
        role: 'CUSTOMER',
        fullName: 'Example User',
        email: 'user@example.test',
        phone: '+15555550123',
        accountStatus: 'ACTIVE',
        verificationLevel: 'BASIC',
        walletId: 'uuid',
        currencyCode: 'EGP',
      },
    },
  })
  @ApiBadRequestResponse({ description: 'Invalid account registration data' })
  @ApiConflictResponse({ description: 'Email or phone is already registered' })
  @ApiForbiddenResponse({
    description: 'Creating an AGENT requires trusted authorization',
  })
  register(@Body() input: RegisterAccountDto): Promise<RegisteredAccount> {
    if (input.role === UserRole.AGENT) {
      throw new ForbiddenException(
        'Use the guarded agent-creation route for AGENT accounts',
      );
    }
    return this.accountsService.register(input);
  }

  @Post('agents')
  @UseGuards(AdminApiKeyGuard)
  @ApiSecurity('adminApiKey')
  @ApiHeader({ name: 'x-admin-api-key', required: true })
  @ApiOperation({ summary: 'Create an AGENT account and initialize its wallet' })
  @ApiCreatedResponse({ description: 'Agent account and wallet created' })
  @ApiBadRequestResponse({ description: 'Invalid account registration data' })
  @ApiConflictResponse({ description: 'Email or phone is already registered' })
  @ApiUnauthorizedResponse({ description: 'Invalid admin API key' })
  createAgent(@Body() input: RegisterAccountDto): Promise<RegisteredAccount> {
    return this.accountsService.register(
      { ...input, role: UserRole.AGENT },
      ADMIN_API_ACTOR,
    );
  }

  @Patch(':id/verify')
  @UseGuards(AdminApiKeyGuard)
  @ApiSecurity('adminApiKey')
  @ApiHeader({ name: 'x-admin-api-key', required: true })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({ summary: 'Upgrade an account to VERIFIED' })
  @ApiOkResponse({ description: 'Account verification level updated' })
  @ApiForbiddenResponse({ description: 'Account verification is not permitted' })
  @ApiUnauthorizedResponse({ description: 'Invalid admin API key' })
  verify(
    @Param('id', ParseUUIDPipe) userId: string,
  ): Promise<AccountIdentity> {
    return this.accountsService.upgradeToVerified(userId, ADMIN_API_ACTOR);
  }
}
