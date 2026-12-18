#!/usr/bin/env node
/**
 * End-to-end check of Payment Processing against the real mock billers and the running app.
 *
 * Prerequisites (see docs/payment-processing.md): `npm run build`, migrations applied, the app and the
 * three mock billers running (TOPUPNET_DUPLICATE_CALLBACKS=true, a short TOPUPNET_CALLBACK_DELAY_MS) and
 * PAYLINK_PUBLIC_URL pointing at the app so TopUpNet can reach /callbacks/topupnet.
 *
 *   DATABASE_URL=postgres://... APP_URL=http://localhost:3000 node scripts/payment-e2e-smoke.cjs
 *
 * It seeds its own billers and customers, so run it on a development database only.
 */
const assert = require('node:assert/strict');
const dataSource = require('../dist/database/data-source.js').default;

const APP_URL = process.env.APP_URL || 'http://localhost:3000';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];

async function check(name, fn) {
  try {
    await fn();
    results.push([name, true]);
    console.log(`PASS  ${name}`);
  } catch (error) {
    results.push([name, false]);
    console.log(`FAIL  ${name}\n      ${error.message}`);
  }
}

async function http(method, path, body, headers = {}) {
  const res = await fetch(`${APP_URL}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

async function seedBiller(name, serviceName, type, code) {
  const [b] = await dataSource.query(
    `INSERT INTO biller (biller_name, protocol, message_format, integration_version, biller_status)
     VALUES ($1,'HTTP','JSON','v1','ACTIVE')
     ON CONFLICT (biller_name) DO UPDATE SET biller_status='ACTIVE' RETURNING biller_id`, [name]);
  const found = await dataSource.query(
    `SELECT biller_service_id FROM biller_service WHERE biller_id=$1 AND external_service_code=$2`, [b.biller_id, code]);
  if (found[0]) return found[0].biller_service_id;
  const [s] = await dataSource.query(
    `INSERT INTO service (service_name, service_type, service_status) VALUES ($1,$2,'ACTIVE')
     ON CONFLICT (service_type) DO UPDATE SET service_status='ACTIVE' RETURNING service_id`, [serviceName, type]);
  const [bs] = await dataSource.query(
    `INSERT INTO biller_service (biller_id, service_id, external_service_code, supports_inquiry, minimum_amount, maximum_amount, service_status)
     VALUES ($1,$2,$3,true,5,10000,'ACTIVE') RETURNING biller_service_id`, [b.biller_id, s.service_id, code]);
  await dataSource.query(
    `INSERT INTO fee_rule (biller_service_id, calculation_type, fixed_fee, effective_from, is_active)
     VALUES ($1,'FIXED',2.50,'2020-01-01',true)`, [bs.biller_service_id]);
  return bs.biller_service_id;
}

async function customer(n, balance) {
  const [u] = await dataSource.query(
    `INSERT INTO user_account (verification_level_id, role, full_name, email, phone, password_hash, account_status)
     VALUES ((SELECT verification_level_id FROM verification_level WHERE level_name='VERIFIED'),'CUSTOMER',$1,$2,$3,'x','ACTIVE')
     RETURNING user_id`, [`E2E ${n}`, `e2e${n}-${Date.now()}@example.com`, `0109${String(Date.now()).slice(-7)}${n}`]);
  const [w] = await dataSource.query(
    `INSERT INTO wallet (owner_user_id, currency_code) VALUES ($1,'EGP') RETURNING wallet_id`, [u.user_id]);
  const top = await http('POST', `/wallets/${w.wallet_id}/top-up`, { amount: String(balance), method: 'CARD_SIMULATED' }, { 'Idempotency-Key': `seed-${n}-${Date.now()}` });
  assert.equal(top.status, 201, 'wallet top-up should succeed');
  return { userId: u.user_id, walletId: w.wallet_id };
}

async function balance(walletId) {
  const rows = await dataSource.query(
    `SELECT balance_bucket AS b, SUM(CASE direction WHEN 'CREDIT' THEN amount ELSE -amount END) AS total
     FROM ledger_entry WHERE wallet_id=$1 GROUP BY balance_bucket`, [walletId]);
  const get = (k) => Number(rows.find((r) => r.b === k)?.total ?? 0).toFixed(2);
  return { available: get('AVAILABLE'), held: get('HELD') };
}

(async () => {
  await dataSource.initialize();
  const electro = await seedBiller('ElectroCo', 'Electricity', 'ELECTRICITY', 'ELECTRO-1');
  const aqua = await seedBiller('AquaCo', 'Water', 'WATER', 'AQUA-1');
  const topup = await seedBiller('TopUpNet', 'Mobile top-up', 'MOBILE', 'TOPUP-1');
  const pay = (c, service, amount, inputs, key) =>
    http('POST', '/payments', { customerUserId: c.userId, billerServiceId: service, amount, customerInputs: inputs }, { 'Idempotency-Key': key });

  await check('ElectroCo v2: pay a bill and complete it', async () => {
    const c = await customer(1, 1000);
    const r = await pay(c, electro, '125.50', { meterNumber: 'METER-1' }, `e-${Date.now()}`);
    assert.equal(r.status, 201);
    assert.equal(r.body.state, 'COMPLETED');
    assert.deepEqual(await balance(c.walletId), { available: '872.00', held: '0.00' });
  });

  await check('HC1 duplicate request over HTTP: one charge, second call returns the first', async () => {
    const c = await customer(2, 1000);
    const key = `dup-${Date.now()}`;
    const a = await pay(c, electro, '100.00', { meterNumber: 'METER-2' }, key);
    const b = await pay(c, electro, '100.00', { meterNumber: 'METER-2' }, key);
    assert.equal(b.status, 200);
    assert.equal(b.body.paymentReference, a.body.paymentReference);
    assert.deepEqual(await balance(c.walletId), { available: '897.50', held: '0.00' });
  });

  await check('HC3 AquaCo rejects an overpayment: Failed, hold released, customer told why', async () => {
    const c = await customer(3, 1000);
    const r = await pay(c, aqua, '500.00', { accountNumber: '987654321' }, `a-${Date.now()}`);
    assert.equal(r.body.state, 'REFUNDED');
    assert.match(r.body.message, /OVERPAYMENT|exceed|bill/i);
    assert.deepEqual(await balance(c.walletId), { available: '1000.00', held: '0.00' });
  });

  await check('ElectroCo declines (METER-DECLINED): Failed, hold released, refunded', async () => {
    const c = await customer(7, 1000);
    const r = await pay(c, electro, '100.00', { meterNumber: 'METER-DECLINED' }, `d-${Date.now()}`);
    assert.equal(r.body.state, 'REFUNDED');
    assert.deepEqual(await balance(c.walletId), { available: '1000.00', held: '0.00' });
  });

  await check('HC2 ElectroCo answers after 12 s: payment is Unknown and the money stays held', async () => {
    const c = await customer(4, 1000);
    const started = Date.now();
    const r = await pay(c, electro, '100.00', { meterNumber: 'SLOW-12S' }, `s-${Date.now()}`);
    assert.equal(r.body.state, 'UNKNOWN');
    assert.ok(Date.now() - started < 11500, 'responded around the 10 s timeout, not after 12 s');
    assert.deepEqual(await balance(c.walletId), { available: '897.50', held: '102.50' });
  });

  await check('HC6 TopUpNet callback delivered twice: completes once', async () => {
    const c = await customer(5, 1000);
    const r = await pay(c, topup, '100.00', { phoneNumber: '01012345678' }, `t-${Date.now()}`);
    assert.equal(r.body.state, 'SENT_TO_BILLER');
    let state = r.body.state;
    for (let i = 0; i < 40 && state !== 'COMPLETED'; i++) {
      await sleep(500);
      state = (await http('GET', `/payments/${r.body.paymentReference}`)).body.state;
    }
    assert.equal(state, 'COMPLETED');
    await sleep(1500); // let the duplicate delivery arrive
    const rows = await dataSource.query(`SELECT processing_result FROM biller_callback WHERE external_payment_reference IS NOT NULL AND payment_id=$1`, [r.body.paymentId]);
    assert.equal(rows.length, 1, 'duplicate callback stored once');
    assert.deepEqual(await balance(c.walletId), { available: '897.50', held: '0.00' });
  });

  await check('TopUpNet failed callback refunds the customer', async () => {
    const c = await customer(6, 1000);
    const r = await pay(c, topup, '100.00', { phoneNumber: '01000000000' }, `tf-${Date.now()}`);
    let state = r.body.state;
    for (let i = 0; i < 40 && state !== 'REFUNDED'; i++) {
      await sleep(500);
      state = (await http('GET', `/payments/${r.body.paymentReference}`)).body.state;
    }
    assert.equal(state, 'REFUNDED');
    assert.deepEqual(await balance(c.walletId), { available: '1000.00', held: '0.00' });
  });

  await dataSource.destroy();
  const failed = results.filter(([, ok]) => !ok).length;
  console.log(`\n${results.length - failed}/${results.length} scenarios passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
