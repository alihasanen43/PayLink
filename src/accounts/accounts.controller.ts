import {
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  HttpStatus,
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
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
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
import { AccountBlockActionDto } from './dto/account-block-action.dto';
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
  @ApiHeader({ name: 'x-admin-key', required: true })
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
  @ApiHeader({ name: 'x-admin-key', required: true })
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

  @Post(':id/block')
  @UseGuards(AdminApiKeyGuard)
  @HttpCode(HttpStatus.OK)
  @ApiHeader({ name: 'x-admin-key', required: true })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({ summary: 'Block an account' })
  @ApiOkResponse({ description: 'Account blocked and audit record written' })
  @ApiBadRequestResponse({ description: 'Invalid block reason or account ID' })
  @ApiConflictResponse({ description: 'Account is not active' })
  @ApiNotFoundResponse({ description: 'Account not found' })
  @ApiUnauthorizedResponse({ description: 'Invalid admin API key' })
  block(
    @Param('id', ParseUUIDPipe) userId: string,
    @Body() input: AccountBlockActionDto,
  ) {
    return this.accountsService.blockAccount(userId, input.reason);
  }

  @Post(':id/unblock')
  @UseGuards(AdminApiKeyGuard)
  @HttpCode(HttpStatus.OK)
  @ApiHeader({ name: 'x-admin-key', required: true })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOperation({ summary: 'Unblock an account' })
  @ApiOkResponse({ description: 'Account unblocked and audit record written' })
  @ApiBadRequestResponse({ description: 'Invalid unblock reason or account ID' })
  @ApiConflictResponse({ description: 'Account is not blocked' })
  @ApiNotFoundResponse({ description: 'Account or active block not found' })
  @ApiUnauthorizedResponse({ description: 'Invalid admin API key' })
  unblock(
    @Param('id', ParseUUIDPipe) userId: string,
    @Body() input: AccountBlockActionDto,
  ) {
    return this.accountsService.unblockAccount(userId, input.reason);
  }
}
