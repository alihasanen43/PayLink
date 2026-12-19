import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { createHarness, describeDb, Harness } from './support/payment-harness';

describeDb('Payment HTTP API (PostgreSQL integration)', () => {
  let h: Harness;
  let app: INestApplication;
  let base: string;

  beforeAll(async () => {
    h = await createHarness();
    process.env.PAYMENT_REQUERY_POLL_MS = '0';
    // The app's DatabaseModule initialises the same shared DataSource, so release the harness connection first.
    await h.dataSource.destroy();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { AppModule } = require('../src/app.module');
    app = await NestFactory.create(AppModule, { logger: ['error'] });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.listen(0);
    base = (await app.getUrl()).replace('[::1]', 'localhost');
  });

  afterAll(async () => {
    await app?.close();
    await h.close();
  });

  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });

  it('documents the payment endpoints in OpenAPI', async () => {
    const doc = SwaggerModule.createDocument(app, new DocumentBuilder().build());
    expect(Object.keys(doc.paths)).toEqual(
      expect.arrayContaining(['/payments', '/payments/inquiry', '/payments/{reference}', '/callbacks/topupnet']),
    );
  });

  it('rejects a payment request without an idempotency key', async () => {
    const c = await h.createCustomer({ balance: '1000' });
    const res = await post('/payments', {
      customerUserId: c.userId, billerServiceId: h.services.electro, amount: '350.00', customerInputs: { meterNumber: '1' },
    });
    expect(res.status).toBe(400);
  });

  it('rejects malformed bodies', async () => {
    const res = await post('/payments', { amount: 'abc' }, { 'Idempotency-Key': 'k1' });
    expect(res.status).toBe(400);
  });

  it('returns 201 for a new payment, 200 for a replay, and 409 when the key is reused with other data', async () => {
    const c = await h.createCustomer({ balance: '1000' });
    const body = {
      customerUserId: c.userId, billerServiceId: h.services.electro, amount: '350.00', customerInputs: { meterNumber: '1' },
    };
    // ElectroCo is not configured in this test, so nothing reaches a biller and the payment is refunded safely.
    const first = await post('/payments', body, { 'Idempotency-Key': 'http-1' });
    expect(first.status).toBe(201);
    const firstBody = await first.json();
    expect(firstBody.state).toBe('REFUNDED');

    const replay = await post('/payments', body, { 'Idempotency-Key': 'http-1' });
    expect(replay.status).toBe(200);
    expect((await replay.json()).paymentReference).toBe(firstBody.paymentReference);

    const conflict = await post('/payments', { ...body, amount: '360.00' }, { 'Idempotency-Key': 'http-1' });
    expect(conflict.status).toBe(409);
    expect(await h.balance(c.walletId)).toEqual({ available: '1000.00', held: '0.00' });
  });

  it('lets support look a payment up by reference with its full history', async () => {
    const c = await h.createCustomer({ balance: '1000' });
    const created = await (await post('/payments', {
      customerUserId: c.userId, billerServiceId: h.services.aqua, amount: '100.00', customerInputs: { accountNumber: '9' },
    }, { 'Idempotency-Key': 'http-2' })).json();
    const res = await fetch(`${base}/payments/${created.paymentReference}`);
    expect(res.status).toBe(200);
    const detail = await res.json();
    expect(detail.history.length).toBeGreaterThanOrEqual(4);
    expect((await fetch(`${base}/payments/NOPE`)).status).toBe(404);
  });

  it('accepts a TopUpNet callback and reports an unknown reference without error', async () => {
    const res = await post('/callbacks/topupnet', { paymentReference: 'PL-NONE', eventId: 'e', status: 'success' });
    expect(res.status).toBe(200);
    expect((await res.json()).result).toBe('UNKNOWN_REFERENCE');
    expect((await post('/callbacks/topupnet', { paymentReference: 'x', status: 'maybe' })).status).toBe(400);
  });
});
