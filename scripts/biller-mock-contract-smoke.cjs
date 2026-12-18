'use strict';

const assert = require('node:assert/strict');
const { ElectroCoAdapter } = require('../dist/biller-integration/adapters/electroco.adapter');
const { AquaCoAdapter } = require('../dist/biller-integration/adapters/aquaco.adapter');
const { TopUpNetAdapter } = require('../dist/biller-integration/adapters/topupnet.adapter');
const { BillerTimeoutError } = require('../dist/biller-integration/clients/biller-client.errors');

process.env.ELECTROCO_BASE_URL ||= 'http://127.0.0.1:4101';
process.env.ELECTROCO_INQUIRY_PATH ||= '/api/v2/inquiry';
process.env.ELECTROCO_PAYMENT_PATH ||= '/api/v2/payments';
process.env.ELECTROCO_API_SECRET ||= 'local-only-electroco-secret';
process.env.AQUACO_BASE_URL ||= 'http://127.0.0.1:4102';
process.env.AQUACO_INQUIRY_PATH ||= '/soap/inquiry';
process.env.AQUACO_PAYMENT_PATH ||= '/soap/payment';
process.env.AQUACO_INQUIRY_SOAP_ACTION ||= 'Inquiry';
process.env.AQUACO_PAYMENT_SOAP_ACTION ||= 'Payment';
process.env.TOPUPNET_BASE_URL ||= 'http://127.0.0.1:4103';
process.env.TOPUPNET_PAYMENT_PATH ||= '/payments';
process.env.BILLER_REQUEST_TIMEOUT_MS ||= '10000';

async function main() {
  const electroCo = new ElectroCoAdapter();
  const electroInquiry = await electroCo.inquire({
    requestReference: 'SMOKE-ECO-INQ-001',
    externalServiceCode: 'ELEC-01',
    customerInputs: { meterNumber: '123456789' },
  });
  assert.equal(electroInquiry.status, 'SUCCESS');
  assert.equal(electroInquiry.billAmountEgp, '125.50');
  console.log('PASS ElectroCo v2 signed inquiry; piasters normalized to EGP 125.50');

  const electroPayment = await electroCo.pay({
    paymentReference: 'SMOKE-ECO-PAY-001',
    externalServiceCode: 'ELEC-01',
    amountEgp: '12.34',
    customerInputs: { meterNumber: '123456789' },
  });
  assert.equal(electroPayment.status, 'SUCCESS');
  console.log('PASS ElectroCo v2 payment; EGP converted to piasters and signed');

  const aquaCo = new AquaCoAdapter();
  const aquaInquiry = await aquaCo.inquire({
    requestReference: 'SMOKE-AQUA-INQ-001',
    externalServiceCode: 'WATER-01',
    customerInputs: { accountNumber: '987654321' },
  });
  assert.equal(aquaInquiry.status, 'SUCCESS');
  assert.equal(aquaInquiry.billAmountEgp, '125.50');
  console.log('PASS AquaCo SOAP-style inquiry; XML response normalized');

  const aquaOverpayment = await aquaCo.pay({
    paymentReference: 'SMOKE-AQUA-PAY-OVER-001',
    externalServiceCode: 'WATER-01',
    amountEgp: '130.00',
    customerInputs: { accountNumber: '987654321' },
  });
  assert.equal(aquaOverpayment.status, 'FAILED');
  assert.equal(aquaOverpayment.responseCode, 'OVERPAYMENT');
  console.log('PASS AquaCo overpayment rejected with OVERPAYMENT');

  const topUpNet = new TopUpNetAdapter();
  const topUpResult = await topUpNet.pay({
    paymentReference: 'SMOKE-TOPUP-PAY-001',
    externalServiceCode: 'MOBILE-01',
    amountEgp: '50.00',
    customerInputs: { phoneNumber: '01012345678' },
    callbackUrl: 'http://localhost:3000/biller-callbacks/topupnet',
  });
  assert.equal(topUpResult.status, 'PENDING');
  assert.ok(topUpResult.externalPaymentReference);
  console.log('PASS TopUpNet immediate accepted response normalized to PENDING');
  console.log('NOTE TopUpNet callback will be sent later; PayLink callback receiver is a later integration step.');

  if (process.argv.includes('--slow')) {
    try {
      await electroCo.pay({
        paymentReference: 'SMOKE-ECO-SLOW-001',
        externalServiceCode: 'ELEC-01',
        amountEgp: '12.34',
        customerInputs: { meterNumber: 'SLOW-12S' },
      });
      throw new Error('Expected the 12-second ElectroCo mock response to time out');
    } catch (error) {
      assert.ok(error instanceof BillerTimeoutError, `Expected BillerTimeoutError, got ${error?.constructor?.name}`);
      console.log('PASS ElectroCo 12-second response exceeds the configured timeout');
    }
  }
}

main().catch((error) => {
  console.error('Biller mock contract smoke test failed:', error);
  process.exitCode = 1;
});
