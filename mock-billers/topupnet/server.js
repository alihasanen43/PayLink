'use strict';

const http = require('node:http');

const PORT = Number(process.env.PORT || 4103);
const CALLBACK_DELAY_MS = Math.max(0, Number(process.env.TOPUPNET_CALLBACK_DELAY_MS || 120000));
const SEND_DUPLICATE_CALLBACKS = String(process.env.TOPUPNET_DUPLICATE_CALLBACKS || 'false').toLowerCase() === 'true';

function sendJson(res, statusCode, body) {
  const encoded = JSON.stringify(body);
  res.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(encoded),
  });
  res.end(encoded);
}

function readJson(req) {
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
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (error) {
        reject(error);
      }
    });
    req.on('error', reject);
  });
}

async function deliverCallback(callbackUrl, payload) {
  try {
    const response = await fetch(callbackUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });
    console.log(`[TopUpNet mock] callback ${payload.eventId} delivered: HTTP ${response.status}`);
    if (SEND_DUPLICATE_CALLBACKS) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      const duplicate = await fetch(callbackUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(5000),
      });
      console.log(`[TopUpNet mock] duplicate callback ${payload.eventId}: HTTP ${duplicate.status}`);
    }
  } catch (error) {
    console.error(`[TopUpNet mock] callback delivery failed for ${payload.paymentReference}:`, error.message);
  }
}

async function handle(req, res) {
  if (req.method === 'GET' && req.url === '/health') {
    return sendJson(res, 200, { status: 'ok', biller: 'TopUpNet' });
  }
  if (req.method !== 'POST' || req.url !== '/payments') {
    return sendJson(res, 404, { error: 'Not found' });
  }

  const payload = await readJson(req);
  if (!payload.reference || !payload.service_code || !payload.amount || !payload.callback_url || !payload.customer_fields) {
    return sendJson(res, 400, { error: 'Invalid TopUpNet payment request' });
  }

  const phoneNumber = String(payload.customer_fields.phoneNumber || '');
  const callbackStatus = phoneNumber.endsWith('0000') ? 'failed' : 'success';
  const externalReference = `TOPUP-${payload.reference}`;
  const eventId = `TOPUP-EVENT-${payload.reference}`;
  const callbackPayload = {
    paymentReference: payload.reference,
    externalPaymentReference: externalReference,
    eventId,
    status: callbackStatus,
  };

  const timer = setTimeout(() => {
    void deliverCallback(payload.callback_url, callbackPayload);
  }, CALLBACK_DELAY_MS);
  // The callback timer must not prevent the mock server from shutting down cleanly.
  timer.unref();

  // TopUpNet acknowledges receipt immediately; final outcome arrives asynchronously.
  return sendJson(res, 202, {
    status: 'accepted',
    reference: externalReference,
    code: '00',
    message: 'Payment accepted for asynchronous processing',
  });
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((error) => {
    console.error('[TopUpNet mock] request failed:', error);
    if (!res.headersSent) sendJson(res, 500, { error: 'Mock server error' });
    else res.destroy();
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[TopUpNet mock] listening on 0.0.0.0:${PORT}; callback delay=${CALLBACK_DELAY_MS}ms; duplicate=${SEND_DUPLICATE_CALLBACKS}`);
});
