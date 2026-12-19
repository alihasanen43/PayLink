
'use strict';

const http = require('node:http');

const PORT = Number(process.env.PORT || 4102);
const DELAY_MS = Math.max(0, Number(process.env.AQUACO_DELAY_MS || 2500));
const BILL_AMOUNT_MINOR = 12550n;

// Project-owned mock payment status storage.
const paymentStatuses = new Map();

function xmlEscape(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sendXml(res, body, statusCode = 200) {
  res.writeHead(statusCode, {
    'content-type': 'text/xml; charset=utf-8',
  });
  res.end(body);
}

function sendHealth(res) {
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ status: 'ok', biller: 'AquaCo' }));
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

    req.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf8'));
    });

    req.on('error', reject);
  });
}

function decodeXml(value) {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function readTag(xml, tag) {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const match = new RegExp(
    `<(?:(?:[\\w.-]+):)?${escaped}[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?${escaped}>`,
    'i',
  ).exec(xml);

  return match
    ? decodeXml(match[1].replace(/<[^>]+>/g, '').trim())
    : undefined;
}

function readFields(xml) {
  const fields = {};

  const expression =
    /<Field>\s*<Name>([\s\S]*?)<\/Name>\s*<Value>([\s\S]*?)<\/Value>\s*<\/Field>/gi;

  for (const match of xml.matchAll(expression)) {
    fields[decodeXml(match[1].trim())] =
      decodeXml(match[2].trim());
  }

  return fields;
}

function toMinorUnits(amount) {
  const value = String(amount || '');
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value);

  if (!match) return null;

  return (
    BigInt(match[1]) * 100n +
    BigInt((match[2] || '').padEnd(2, '0') || '0')
  );
}

function soapResponse(operation, values) {
  const tags = Object.entries(values)
    .map(([key, value]) =>
      `<${key}>${xmlEscape(value ?? '')}</${key}>`,
    )
    .join('');

  return (
    `<?xml version="1.0" encoding="utf-8"?>` +
    `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">` +
    `<soap:Body><${operation}Response>${tags}</${operation}Response></soap:Body></soap:Envelope>`
  );
}

async function handle(req, res) {
  if (req.method === 'GET' && req.url === '/health') {
    return sendHealth(res);
  }

  const allowedRoutes = [
    '/soap/inquiry',
    '/soap/payment',
    '/soap/payment-status',
  ];

  if (req.method !== 'POST' || !allowedRoutes.includes(req.url)) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    return res.end('Not found');
  }

  if (!String(req.headers['content-type'] || '').includes('text/xml')) {
    return sendXml(
      res,
      soapResponse('Error', {
        Status: 'Rejected',
        ErrorCode: 'INVALID_CONTENT_TYPE',
        Message: 'Expected text/xml',
      }),
      415,
    );
  }

  const xml = await readBody(req);
  const reference = readTag(xml, 'Reference') || 'UNKNOWN';
  const serviceCode = readTag(xml, 'ServiceCode');
  const fields = readFields(xml);

  if (!serviceCode || !readTag(xml, 'Envelope')) {
    return sendXml(
      res,
      soapResponse('Error', {
        Status: 'Rejected',
        ErrorCode: 'INVALID_SOAP_REQUEST',
        Message: 'Invalid SOAP-style request',
      }),
      400,
    );
  }

  // Query the result of an existing payment.
  // This endpoint never initiates another payment.
  if (req.url === '/soap/payment-status') {
    const paymentReference = String(
      fields.PaymentReference || reference,
    ).trim();

    if (!paymentReference || paymentReference === 'UNKNOWN') {
      return sendXml(
        res,
        soapResponse('PaymentStatus', {
          Status: 'Rejected',
          ErrorCode: 'MISSING_PAYMENT_REFERENCE',
          Message: 'Payment reference is required',
        }),
        400,
      );
    }

    return sendXml(
      res,
      soapResponse('PaymentStatus', {
        Status: paymentStatuses.get(paymentReference) || 'Unavailable',
        ExternalReference: `AQUA-PAY-${paymentReference}`,
        Message: 'Payment status retrieved',
      }),
    );
  }

  if (req.url === '/soap/inquiry') {
    await new Promise((resolve) => setTimeout(resolve, DELAY_MS));

    if (!fields.accountNumber || fields.accountNumber === 'NOT-FOUND') {
      return sendXml(
        res,
        soapResponse('Inquiry', {
          Status: 'Rejected',
          BillAmount: '',
          ExternalReference: `AQUA-INQ-${reference}`,
          ErrorCode: 'ACCOUNT_NOT_FOUND',
          Message: 'Water account was not found',
        }),
      );
    }

    return sendXml(
      res,
      soapResponse('Inquiry', {
        Status: 'Success',
        BillAmount: '125.50',
        ExternalReference: `AQUA-INQ-${reference}`,
        ResponseCode: '00',
        Message: 'Water bill found',
      }),
    );
  }

  // Payment processing starts here.
  const paymentReference = String(
    fields.PaymentReference || reference,
  ).trim();

  if (!paymentReference || paymentReference === 'UNKNOWN') {
    return sendXml(
      res,
      soapResponse('Payment', {
        Status: 'Rejected',
        ErrorCode: 'MISSING_PAYMENT_REFERENCE',
        Message: 'Payment reference is required',
      }),
      400,
    );
  }

  const amountMinor = toMinorUnits(fields.PaymentAmount);

  if (amountMinor === null) {
    paymentStatuses.set(paymentReference, 'Rejected');

    return sendXml(
      res,
      soapResponse('Payment', {
        Status: 'Rejected',
        ExternalReference: `AQUA-PAY-${paymentReference}`,
        ErrorCode: 'INVALID_AMOUNT',
        Message: 'PaymentAmount must have at most two decimal places',
      }),
    );
  }

  if (amountMinor > BILL_AMOUNT_MINOR) {
    paymentStatuses.set(paymentReference, 'Rejected');

    return sendXml(
      res,
      soapResponse('Payment', {
        Status: 'Rejected',
        ExternalReference: `AQUA-PAY-${paymentReference}`,
        ErrorCode: 'OVERPAYMENT',
        Message: 'Payment exceeds bill amount',
      }),
    );
  }

  // Payment is being processed.
  paymentStatuses.set(paymentReference, 'Pending');

  await new Promise((resolve) => setTimeout(resolve, DELAY_MS));

  // Payment has now completed successfully.
  paymentStatuses.set(paymentReference, 'Paid');

  return sendXml(
    res,
    soapResponse('Payment', {
      Status: 'Success',
      ExternalReference: `AQUA-PAY-${paymentReference}`,
      ResponseCode: '00',
      Message: 'Water bill payment accepted',
    }),
  );
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((error) => {
    console.error('[AquaCo mock] request failed:', error);

    if (!res.headersSent) {
      sendXml(
        res,
        soapResponse('Error', {
          Status: 'Rejected',
          ErrorCode: 'MOCK_ERROR',
          Message: 'Mock server error',
        }),
        500,
      );
    } else {
      res.destroy();
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(
    `[AquaCo mock] listening on 0.0.0.0:${PORT}; delay=${DELAY_MS}ms`,
  );
});
