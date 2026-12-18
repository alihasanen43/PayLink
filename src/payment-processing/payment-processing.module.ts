import { Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module';
import { BillerAdapterFactory } from '../biller-integration/biller-adapter.factory';
import { BillerIntegrationModule } from '../biller-integration/biller-integration.module';
import { BillerIntegrationService } from '../biller-integration/biller-integration.service';
import { BillerCode } from '../biller-integration/dto/biller-code.enum';
import { TopUpNetService } from '../biller-integration/services/topupnet.service';
import { FeesModule } from '../fees/fees.module';
import { WalletModule } from '../wallet/wallet.module';
import { BillerCallbackService, CALLBACK_ENV } from './biller-callback.service';
import { loadPaymentRules } from './config/payment-rules.config';
import { PaymentEventBus } from './payment-event-bus';
import { PaymentRepository } from './payment.repository';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { BILLER_GATEWAY, BILLER_STATUS_PORT, PAYMENT_RULES } from './ports';
import { RequeryService } from './requery.service';
import { ReconciliationResultConsumer } from './reconciliation-result.consumer';

@Module({
  imports: [WalletModule, FeesModule, BillerIntegrationModule, EventsModule],
  controllers: [PaymentsController],
  providers: [
    PaymentRepository,
    PaymentEventBus,
    PaymentsService,
    BillerCallbackService,
    RequeryService,
    ReconciliationResultConsumer,
    { provide: PAYMENT_RULES, useFactory: () => loadPaymentRules() },
    { provide: CALLBACK_ENV, useValue: process.env },
    { provide: BILLER_GATEWAY, useExisting: BillerIntegrationService },
    {provide: BILLER_STATUS_PORT, useExisting: BillerIntegrationService,},
    // Reuses the factory's TopUpNet service so the Biller Integration module stays unchanged.
    {
      provide: TopUpNetService,
      useFactory: (factory: BillerAdapterFactory) => factory.getService(BillerCode.TOP_UP_NET) as TopUpNetService,
      inject: [BillerAdapterFactory],
    },
  ],
  // Durable payment events are written through EventBus; reconciliation results are
  // consumed by ReconciliationResultConsumer and applied through PaymentsService.
  exports: [PaymentsService, PaymentEventBus],
})
export class PaymentProcessingModule {}
