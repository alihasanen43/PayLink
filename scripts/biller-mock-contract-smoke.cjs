'use strict';

const assert = require('node:assert/strict');

const {
  ElectroCoAdapter,
} = require('../dist/biller-integration/adapters/electroco.adapter');

const {
  AquaCoAdapter,
} = require('../dist/biller-integration/adapters/aquaco.adapter');

const {
  TopUpNetAdapter,
} = require('../dist/biller-integration/adapters/topupnet.adapter');

const {
  BillerTimeoutError,
} = require('../dist/biller-integration/clients/biller-client.errors');

// ElectroCo mock configuration.
process.env.ELECTROCO_BASE_URL ||= 'http://127.0.0.1:4101';
process.env.ELECTROCO_INQUIRY_PATH ||= '/api/v2/inquiry';
process.env.ELECTROCO_PAYMENT_PATH ||= '/api/v2/payments';
process.env.ELECTROCO_STATUS_PATH ||= '/api/v2/payments/status';
process.env.ELECTROCO_API_SECRET ||= 'local-only-electroco-secret';

// AquaCo mock configuration.
process.env.AQUACO_BASE_URL ||= 'http://127.0.0.1:4102';
process.env.AQUACO_INQUIRY_PATH ||= '/soap/inquiry';
process.env.AQUACO_PAYMENT_PATH ||= '/soap/payment';
process.env.AQUACO_STATUS_PATH ||= '/soap/payment-status';
process.env.AQUACO_INQUIRY_SOAP_ACTION ||= 'Inquiry';
process.env.AQUACO_PAYMENT_SOAP_ACTION ||= 'Payment';
process.env.AQUACO_STATUS_SOAP_ACTION ||= 'PaymentStatus';

// TopUpNet mock configuration.
process.env.TOPUPNET_BASE_URL ||= 'http://127.0.0.1:4103';
process.env.TOPUPNET_PAYMENT_PATH ||= '/payments';
process.env.TOPUPNET_STATUS_PATH ||= '/payments';

// The callback is sent by the mock container, not by this host process.
// "app" resolves to the PayLink API container on the Compose network.
process.env.TOPUPNET_CALLBACK_URL ||=
  'http://app:3000/callbacks/topupnet';

process.env.BILLER_REQUEST_TIMEOUT_MS ||= '10000';

const WAIT_FOR_TOPUPNET_FINAL = process.argv.includes(
  '--wait-topupnet-final',
);

const TEST_SLOW_TIMEOUT = process.argv.includes('--slow');

const runId = Date.now().toString(36).toUpperCase();

function reference(name) {
  return `SMOKE-${runId}-${name}`;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForStatus(
  adapter,
  paymentReference,
  expectedStatuses,
  timeoutMs,
) {
  const startedAt = Date.now();
  let lastStatus = 'UNAVAILABLE';

  while (Date.now() - startedAt < timeoutMs) {
    lastStatus = await adapter.queryPaymentStatus(paymentReference);

    if (expectedStatuses.includes(lastStatus)) {
      return lastStatus;
    }

    await delay(500);
  }

  throw new Error(
    `Timed out waiting for ${paymentReference}. ` +
    `Expected ${expectedStatuses.join(' or ')}, last status was ${lastStatus}.`,
  );
}

async function main() {
  console.log(`Running biller mock contract checks (${runId})...`);

  // ---------------------------------------------------------
  // 1. ElectroCo: signed REST/JSON API v2
  // ---------------------------------------------------------

  const electroCo = new ElectroCoAdapter();

  const electroInquiryReference = reference('ECO-INQ');

  const electroInquiry = await electroCo.inquire({
    requestReference: electroInquiryReference,
    externalServiceCode: 'ELEC-01',
    customerInputs: {
      meterNumber: '123456789',
    },
  });

  assert.equal(electroInquiry.status, 'SUCCESS');
  assert.equal(electroInquiry.billAmountEgp, '125.50');

  console.log(
    'PASS ElectroCo inquiry: signed request and piasters normalized to EGP 125.50',
  );

  // Successful payment.
  const electroPaymentReference = reference('ECO-PAID');

  const electroPayment = await electroCo.pay({
    paymentReference: electroPaymentReference,
    externalServiceCode: 'ELEC-01',
    amountEgp: '12.34',
    customerInputs: {
      meterNumber: '123456789',
    },
  });

  assert.equal(electroPayment.status, 'SUCCESS');

  console.log(
    'PASS ElectroCo payment: EGP converted to piasters and request signed',
  );

  const electroPaidStatus = await electroCo.queryPaymentStatus(
    electroPaymentReference,
  );

  assert.equal(electroPaidStatus, 'PAID');

  console.log(
    'PASS ElectroCo status query: successful payment normalized to PAID',
  );

  // Refused payment.
  const electroRefusedReference = reference('ECO-REFUSED');

  const electroRefused = await electroCo.pay({
    paymentReference: electroRefusedReference,
    externalServiceCode: 'ELEC-01',
    amountEgp: '12.34',
    customerInputs: {
      meterNumber: 'METER-DECLINED',
    },
  });

  assert.equal(electroRefused.status, 'FAILED');

  const electroRefusedStatus = await electroCo.queryPaymentStatus(
    electroRefusedReference,
  );

  assert.equal(electroRefusedStatus, 'REFUSED');

  console.log(
    'PASS ElectroCo status query: declined payment normalized to REFUSED',
  );

  // Unknown reference.
  const electroUnknownStatus = await electroCo.queryPaymentStatus(
    reference('ECO-MISSING'),
  );

  assert.equal(electroUnknownStatus, 'UNAVAILABLE');

  console.log(
    'PASS ElectroCo status query: unknown reference normalized to UNAVAILABLE',
  );

  // ---------------------------------------------------------
  // 2. AquaCo: SOAP/XML API
  // ---------------------------------------------------------

  const aquaCo = new AquaCoAdapter();

  const aquaInquiry = await aquaCo.inquire({
    requestReference: reference('AQUA-INQ'),
    externalServiceCode: 'WATER-01',
    customerInputs: {
      accountNumber: '987654321',
    },
  });

  assert.equal(aquaInquiry.status, 'SUCCESS');
  assert.equal(aquaInquiry.billAmountEgp, '125.50');

  console.log(
    'PASS AquaCo inquiry: SOAP/XML response normalized',
  );

  // Successful payment.
  const aquaPaidReference = reference('AQUA-PAID');

  const aquaPayment = await aquaCo.pay({
    paymentReference: aquaPaidReference,
    externalServiceCode: 'WATER-01',
    amountEgp: '100.00',
    customerInputs: {
      accountNumber: '987654321',
    },
  });

  assert.equal(aquaPayment.status, 'SUCCESS');

  const aquaPaidStatus = await aquaCo.queryPaymentStatus(
    aquaPaidReference,
  );

  assert.equal(aquaPaidStatus, 'PAID');

  console.log(
    'PASS AquaCo status query: completed payment normalized to PAID',
  );

  // Overpayment is rejected by the mock.
  const aquaRefusedReference = reference('AQUA-REFUSED');

  const aquaOverpayment = await aquaCo.pay({
    paymentReference: aquaRefusedReference,
    externalServiceCode: 'WATER-01',
    amountEgp: '130.00',
    customerInputs: {
      accountNumber: '987654321',
    },
  });

  assert.equal(aquaOverpayment.status, 'FAILED');
  assert.equal(aquaOverpayment.responseCode, 'OVERPAYMENT');

  const aquaRefusedStatus = await aquaCo.queryPaymentStatus(
    aquaRefusedReference,
  );

  assert.equal(aquaRefusedStatus, 'REFUSED');

  console.log(
    'PASS AquaCo status query: rejected overpayment normalized to REFUSED',
  );

  const aquaUnknownStatus = await aquaCo.queryPaymentStatus(
    reference('AQUA-MISSING'),
  );

  assert.equal(aquaUnknownStatus, 'UNAVAILABLE');

  console.log(
    'PASS AquaCo status query: unknown reference normalized to UNAVAILABLE',
  );

  // ---------------------------------------------------------
  // 3. TopUpNet: asynchronous REST/JSON API
  // ---------------------------------------------------------

  const topUpNet = new TopUpNetAdapter();

  const topUpPaymentReference = reference('TOPUP-PENDING');

  const topUpResult = await topUpNet.pay({
    paymentReference: topUpPaymentReference,
    externalServiceCode: 'MOBILE-01',
    amountEgp: '50.00',
    customerInputs: {
      phoneNumber: '01012345678',
    },
    callbackUrl: process.env.TOPUPNET_CALLBACK_URL,
  });

  assert.equal(topUpResult.status, 'PENDING');
  assert.ok(topUpResult.externalPaymentReference);

  console.log(
    'PASS TopUpNet payment: asynchronous acceptance normalized to PENDING',
  );

  const topUpPendingStatus = await topUpNet.queryPaymentStatus(
    topUpPaymentReference,
  );

  assert.equal(topUpPendingStatus, 'PENDING');

  console.log(
    'PASS TopUpNet status query: accepted payment normalized to PENDING',
  );

  const topUpUnknownStatus = await topUpNet.queryPaymentStatus(
    reference('TOPUP-MISSING'),
  );

  assert.equal(topUpUnknownStatus, 'UNAVAILABLE');

  console.log(
    'PASS TopUpNet status query: unknown reference normalized to UNAVAILABLE',
  );

  if (WAIT_FOR_TOPUPNET_FINAL) {
    const timeoutMs = Number(
      process.env.TOPUPNET_FINAL_STATUS_TIMEOUT_MS || 150000,
    );

    const finalStatus = await waitForStatus(
      topUpNet,
      topUpPaymentReference,
      ['PAID', 'REFUSED'],
      timeoutMs,
    );

    assert.equal(finalStatus, 'PAID');

    console.log(
      'PASS TopUpNet final status query: asynchronous payment normalized to PAID',
    );
  } else {
    console.log(
      'NOTE TopUpNet final status is checked only with --wait-topupnet-final.',
    );
    console.log(
      'NOTE The mock callback URL targets the PayLink API container at /callbacks/topupnet.',
    );
    console.log(
      'NOTE This script creates payments directly through adapters, not through the PayLink payment API. ' +
      'The callback therefore has no matching persisted payment and cannot demonstrate wallet settlement.',
    );
  }

  // ---------------------------------------------------------
  // 4. Optional ElectroCo timeout test
  // ---------------------------------------------------------

  if (TEST_SLOW_TIMEOUT) {
    try {
      await electroCo.pay({
        paymentReference: reference('ECO-SLOW'),
        externalServiceCode: 'ELEC-01',
        amountEgp: '12.34',
        customerInputs: {
          meterNumber: 'SLOW-12S',
        },
      });

      throw new Error(
        'Expected the 12-second ElectroCo mock response to time out',
      );
    } catch (error) {
      assert.ok(
        error instanceof BillerTimeoutError,
        `Expected BillerTimeoutError, got ${error?.constructor?.name}`,
      );

      console.log(
        'PASS ElectroCo timeout: 12-second response exceeded configured request timeout',
      );
    }
  }

  console.log('\nAll requested biller mock contract checks passed.');
}

main().catch((error) => {
  console.error('\nBiller mock contract smoke test failed:', error);
  process.exitCode = 1;
});