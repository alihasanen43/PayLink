'use strict';

const http = require('node:http');
const { createHmac, timingSafeEqual } = require('node:crypto');

const PORT = Number(process.env.PORT || 4101);
const SECRET = process.env.ELECTROCO_API_SECRET || 'local-only-electroco-secret';
const paymentStatuses = new Map();

function sendJson(res, statusCode, body) {
  const encoded = JSON.stringify(body);
  res.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(encoded),
  });
  res.end(encoded);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1024 * 1024) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function validSignature(rawBody, suppliedSignature) {
  if (typeof suppliedSignature !== 'string' || !suppliedSignature) return false;
  const expected = createHmac('sha256', SECRET).update(rawBody).digest('hex');
  const expectedBuffer = Buffer.from(expected, 'hex');
  let suppliedBuffer;
  try {
    suppliedBuffer = Buffer.from(suppliedSignature, 'hex');
  } catch {
    return false;
  }
  return suppliedBuffer.length === expectedBuffer.length
    && timingSafeEqual(suppliedBuffer, expectedBuffer);
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function handle(req, res) {
  if (req.method === 'GET' && req.url === '/health') {
    return sendJson(res, 200, { status: 'ok', biller: 'ElectroCo', apiVersion: 2 });
  }

  if (
  req.method !== 'POST' ||
  ![
    '/api/v2/inquiry',
    '/api/v2/payments',
    '/api/v2/payments/status',
  ].includes(req.url)
) {
    return sendJson(res, 404, { error: 'Not found' });
  }

  const rawBody = await readBody(req);
  if (!validSignature(rawBody, req.headers['x-signature'])) {
    return sendJson(res, 401, {
      status: 'failed',
      response_code: 'INVALID_SIGNATURE',
      message: 'A valid X-Signature header is required',
    });
  }

  let payload;
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return sendJson(res, 400, { error: 'Invalid JSON' });
  }

  if (req.url === '/api/v2/payments/status') {
  if (
    payload.api_version !== 2 ||
    typeof payload.payment_ref !== 'string' ||
    !payload.payment_ref.trim()
  ) {
    return sendJson(res, 400, {
      error: 'Invalid payment status query',
    });
  }

  return sendJson(res, 200, {
    status: paymentStatuses.get(payload.payment_ref) || 'unavailable',
    external_reference: `ECO-PAY-${payload.payment_ref}`,
  });
}
  if (payload.api_version !== 2 || !payload.service_code || !payload.customer_fields) {
    return sendJson(res, 400, { error: 'Invalid ElectroCo v2 request' });
  }

  const meterNumber = String(payload.customer_fields.meterNumber || '');

  if (req.url === '/api/v2/inquiry') {
    if (!meterNumber || meterNumber === 'NOT-FOUND') {
      return sendJson(res, 200, {
        status: 'failed',
        response_code: 'METER_NOT_FOUND',
        message: 'Meter number was not found',
      });
    }
    return sendJson(res, 200, {
      status: 'success',
      bill_amount_piasters: '12550',
      external_reference: `ECO-INQ-${payload.request_ref}`,
      response_code: '00',
      message: 'Bill inquiry successful',
    });
  }

  if (
  !/^\d+$/.test(String(payload.amount_piasters || '')) ||
  !payload.payment_ref
) {
  return sendJson(res, 400, {
    error: 'Valid payment_ref and amount_piasters are required',
  });
}

paymentStatuses.set(payload.payment_ref, 'pending');

if (meterNumber === 'SLOW-12S') {
  await delay(12_000);
}

  if (meterNumber === 'METER-DECLINED') {
  paymentStatuses.set(payload.payment_ref, 'refused');

  if (res.destroyed || res.writableEnded) return;

  return sendJson(res, 200, {
    status: 'failed',
    external_reference: `ECO-PAY-${payload.payment_ref}`,
    response_code: 'PAYMENT_DECLINED',
    message: 'ElectroCo declined this payment',
  });
}

  paymentStatuses.set(payload.payment_ref, 'paid');

if (res.destroyed || res.writableEnded) return;

return sendJson(res, 200, {
  status: 'paid',
  external_reference: `ECO-PAY-${payload.payment_ref}`,
  response_code: '00',
  message: 'Payment completed immediately',
});
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((error) => {
    console.error('[ElectroCo mock] request failed:', error);
    if (!res.headersSent) sendJson(res, 500, { error: 'Mock server error' });
    else res.destroy();
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[ElectroCo mock] listening on 0.0.0.0:${PORT} (API v2)`);
});
