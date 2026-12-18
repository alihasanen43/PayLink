import 'reflect-metadata';
import { AddressInfo } from 'node:net';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AccountsController } from '../src/accounts/accounts.controller';
import { AccountsService } from '../src/accounts/accounts.service';
import { AdminApiKeyGuard } from '../src/accounts/admin-api-key.guard';
import { setupSwagger } from '../src/openapi';
import { FeeCalculatorService } from '../src/fees/fee-calculator.service';
import { FeesController } from '../src/fees/fees.controller';
import { WalletController } from '../src/wallet/wallet.controller';
import { WalletService } from '../src/wallet/wallet.service';

@Module({
  controllers: [AccountsController, WalletController, FeesController],
  providers: [
    { provide: AccountsService, useValue: {} },
    { provide: WalletService, useValue: {} },
    { provide: FeeCalculatorService, useValue: {} },
    AdminApiKeyGuard,
  ],
})
class OpenApiTestModule {}

describe('Member 1 OpenAPI routes', () => {
  it('serves every Member 1 route in the /api-docs JSON document', async () => {
    const app = await NestFactory.create(OpenApiTestModule, { logger: false });
    try {
      setupSwagger(app);
      await app.listen(0, '127.0.0.1');
      const { port } = app.getHttpServer().address() as AddressInfo;
      const response = await fetch(
        `http://127.0.0.1:${port}/api-docs-json`,
      );
      expect(response.status).toBe(200);
      const document = (await response.json()) as {
        paths: Record<string, unknown>;
      };

      expect(Object.keys(document.paths)).toEqual(
        expect.arrayContaining([
          '/accounts/register',
          '/accounts/agents',
          '/accounts/{id}/verify',
          '/wallets/{id}/balance',
          '/wallets/{id}/transactions',
          '/wallets/{id}/top-up',
          '/fees/quote',
        ]),
      );
    } finally {
      await app.close();
    }
  });
});
