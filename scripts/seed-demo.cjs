#!/usr/bin/env node
/**
 * Seeds demo data for trying the payment flow: the three billers with a 2.50 EGP fixed fee, the 40% agent
 * commission rule, a customer with 1,000 EGP and an agent. Safe to run more than once.
 *
 *   docker compose exec app node scripts/seed-demo.cjs        (app must be running)
 *   DATABASE_URL=... APP_URL=http://localhost:3000 node scripts/seed-demo.cjs
 */
const dataSource = require('../dist/database/data-source.js').default;
const APP_URL = process.env.APP_URL || 'http://localhost:3000';

async function biller(name, serviceName, type, code) {
  const [b] = await dataSource.query(
    `INSERT INTO biller (biller_name, protocol, message_format, integration_version, biller_status)
     VALUES ($1,'HTTP','JSON','v1','ACTIVE')
     ON CONFLICT (biller_name) DO UPDATE SET biller_status='ACTIVE' RETURNING biller_id`, [name]);
  const existing = await dataSource.query(
    `SELECT biller_service_id FROM biller_service WHERE biller_id=$1 AND external_service_code=$2`, [b.biller_id, code]);
  if (existing[0]) return existing[0].biller_service_id;
  const [s] = await dataSource.query(
    `INSERT INTO service (service_name, service_type, service_status) VALUES ($1,$2,'ACTIVE')
     ON CONFLICT (service_type) DO UPDATE SET service_status='ACTIVE' RETURNING service_id`, [serviceName, type]);
  const [bs] = await dataSource.query(
    `INSERT INTO biller_service (biller_id, service_id, external_service_code, supports_inquiry, minimum_amount, maximum_amount, service_status)
     VALUES ($1,$2,$3,$4,5,10000,'ACTIVE') RETURNING biller_service_id`, [b.biller_id, s.service_id, code, type !== 'MOBILE']);
  await dataSource.query(
    `INSERT INTO fee_rule (biller_service_id, calculation_type, fixed_fee, effective_from, is_active)
     VALUES ($1,'FIXED',2.50,'2020-01-01',true)`, [bs.biller_service_id]);
  return bs.biller_service_id;
}

async function account(email, phone, name, role, level, topUp) {
  let [u] = await dataSource.query(`SELECT user_id FROM user_account WHERE email=$1`, [email]);
  let walletId;
  if (!u) {
    [u] = await dataSource.query(
      `INSERT INTO user_account (verification_level_id, role, full_name, email, phone, password_hash, account_status)
       VALUES ((SELECT verification_level_id FROM verification_level WHERE level_name=$1),$2,$3,$4,$5,'demo-only','ACTIVE')
       RETURNING user_id`, [level, role, name, email, phone]);
    [{ wallet_id: walletId }] = await dataSource.query(
      `INSERT INTO wallet (owner_user_id, currency_code) VALUES ($1,'EGP') RETURNING wallet_id`, [u.user_id]);
    if (topUp) {
      const res = await fetch(`${APP_URL}/wallets/${walletId}/top-up`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'Idempotency-Key': `demo-seed-${u.user_id}` },
        body: JSON.stringify({ amount: topUp, method: 'CARD_SIMULATED' }),
      });
      if (res.status !== 201) throw new Error(`Top-up failed with HTTP ${res.status}; is the app running at ${APP_URL}?`);
    }
  } else {
    [{ wallet_id: walletId }] = await dataSource.query(`SELECT wallet_id FROM wallet WHERE owner_user_id=$1`, [u.user_id]);
  }
  return { userId: u.user_id, walletId };
}

(async () => {
  await dataSource.initialize();
  const rule = await dataSource.query(`SELECT 1 FROM commission_rule WHERE is_active LIMIT 1`);
  if (!rule.length) {
    await dataSource.query(`INSERT INTO commission_rule (commission_rate, effective_from, is_active) VALUES (40, '2020-01-01', true)`);
  }
  const out = {
    billerServices: {
      electroCo: await biller('ElectroCo', 'Electricity bill', 'ELECTRICITY', 'ELECTRO-1'),
      aquaCo: await biller('AquaCo', 'Water bill', 'WATER', 'AQUA-1'),
      topUpNet: await biller('TopUpNet', 'Mobile top-up', 'MOBILE', 'TOPUP-1'),
    },
    customer: await account('sara@example.com', '01000000001', 'Sara (demo customer)', 'CUSTOMER', 'VERIFIED', '1000.00'),
    agent: await account('agent@example.com', '01000000002', 'Demo agent', 'AGENT', 'VERIFIED', null),
  };
  console.log(JSON.stringify(out, null, 2));
  await dataSource.destroy();
})().catch((e) => { console.error(e.message); process.exit(1); });
