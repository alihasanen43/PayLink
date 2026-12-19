# PayLink Mock Biller Contracts

This document describes the three project-owned mock biller services used by PayLink:

- ElectroCo
- AquaCo
- TopUpNet

These mock services allow PayLink to test different communication protocols, provider responses, timeouts, asynchronous callbacks and payment status recovery.

## 1. Important Contract Note

The project brief specifies the billers' protocols and required behavior. It does not prescribe exact JSON property names, XML element names, signature headers or cryptographic algorithms.

Therefore, the request and response formats described in this document are **project-owned mock contracts** designed for this implementation. They are not representations of actual external provider APIs.

## 2. Starting the Mock Servers

The mock servers are configured through `docker-compose.billers.yml`, which overlays the main application Compose configuration.

From the repository root:

```powershell
docker compose -f docker-compose.yml -f docker-compose.billers.yml config --services
```

Build and start all services:

```powershell
docker compose -f docker-compose.yml -f docker-compose.billers.yml up -d --build
```

Check service status:

```powershell
docker compose -f docker-compose.yml -f docker-compose.billers.yml ps
```

Expected services:

| Service | Port |
|---|---:|
| PayLink application | 3000 |
| PostgreSQL | 5432 |
| ElectroCo mock | 4101 |
| AquaCo mock | 4102 |
| TopUpNet mock | 4103 |
| Event worker | Internal |

## 3. Health Checks

Each mock server exposes a health endpoint.

```powershell
Invoke-RestMethod http://localhost:4101/health
Invoke-RestMethod http://localhost:4102/health
Invoke-RestMethod http://localhost:4103/health
```

The application health endpoint is:

`GET /health`

## 4. ElectroCo API v2

**Protocol:** REST / JSON
**Port:** 4101

### Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/v2/inquiry` | Retrieve a bill inquiry |
| POST | `/api/v2/payments` | Submit a payment |
| POST | `/api/v2/payments/status` | Query an existing payment |

### Authentication and signing

Every request requires the `X-Signature` header.

The mock verifies an HMAC-SHA256 hexadecimal digest calculated from the exact raw JSON request body using `ELECTROCO_API_SECRET`.

The signature is a project-owned mock-contract decision.

### Inquiry request

The request uses:

- `api_version`
- `request_ref`
- `service_code`
- `customer_fields.meterNumber`

A successful inquiry returns the bill amount in integer piasters.

Example:

`12550` = EGP 125.50.

### Payment request

The payment request uses:

- `api_version`
- `payment_ref`
- `service_code`
- `amount_piasters`
- `customer_fields`

The amount must be an integer string representing piasters.

The mock normally confirms a payment immediately.

### Deterministic test scenarios

| Meter number | Behavior |
|---|---|
| `123456789` | Successful payment |
| `METER-DECLINED` | Payment refused |
| `NOT-FOUND` | Inquiry returns meter not found |
| `SLOW-12S` | Payment response is delayed for 12 seconds |

The 12-second fixture exceeds PayLink's default 10-second biller timeout.

The mock records the payment as pending before the delay and stores the final result after processing. This allows a later status query to retrieve the original payment outcome even when the initial HTTP response was lost.

### Payment status request

Endpoint:

`POST /api/v2/payments/status`

Request fields:

```json
{
  "api_version": 2,
  "payment_ref": "PAYMENT-REFERENCE"
}
```

The request must also include a valid `X-Signature` header.

The response returns the existing payment's status and external reference.

## 5. AquaCo

**Protocol:** SOAP-style XML over HTTP
**Port:** 4102

### Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/soap/inquiry` | Retrieve a water bill inquiry |
| POST | `/soap/payment` | Submit a water bill payment |
| POST | `/soap/payment-status` | Query an existing payment |

### Request format

AquaCo accepts SOAP-style XML requests.

The mock recognizes:

- `Reference`
- `ServiceCode`
- `Fields`
- `Field`
- `Name`
- `Value`

The adapter uses the configured SOAPAction header for each operation.

### Inquiry behavior

The successful fixture returns a bill amount of EGP 125.50.

An account number of `NOT-FOUND` produces an account-not-found response.

### Payment behavior

The bill amount is EGP 125.50.

| Payment amount | Result |
|---|---|
| Below EGP 125.50 | Accepted |
| Equal to EGP 125.50 | Accepted |
| Above EGP 125.50 | Rejected with `OVERPAYMENT` |
| Invalid monetary format | Rejected |

The default configured response delay is 2.5 seconds, adjustable through `AQUACO_DELAY_MS`.

### Payment status request

Endpoint:

`POST /soap/payment-status`

The request contains the original payment reference in the `PaymentReference` field.

The response contains a `Status` element and an external reference.

The mock stores payment states in memory and reports:

- `Pending` while processing.
- `Paid` after successful processing.
- `Rejected` for invalid or excessive payment amounts.
- `Unavailable` for an unknown reference.

## 6. TopUpNet

**Protocol:** REST / JSON, asynchronous
**Port:** 4103

### Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/payments` | Submit an asynchronous payment |
| GET | `/payments/:reference/status` | Retrieve an existing payment status |

### Initial payment response

TopUpNet immediately responds with HTTP 202 and an `accepted` status.

This means the payment request was received, not that the payment has completed.

PayLink therefore initially maps the result to `PENDING`.

### Asynchronous callback

After the configured delay, the mock sends a callback to the supplied callback URL.

The PayLink callback endpoint is:

`POST /callbacks/topupnet`

The callback contains:

- `paymentReference`
- `externalPaymentReference`
- `eventId`
- `status`

The final callback status is either `success` or `failed`.

### Deterministic callback behavior

The phone number determines the outcome:

| Phone number | Callback result |
|---|---|
| Ending in `0000` | `failed` |
| Any other phone number | `success` |

The default callback delay is 120 seconds.

Set `TOPUPNET_DUPLICATE_CALLBACKS=true` to simulate duplicate delivery of the same callback event.

### Callback authentication

When `TOPUPNET_CALLBACK_SECRET` is configured in the PayLink application environment, the callback endpoint requires the matching `X-Callback-Token` header.

If the secret is not configured, token authentication is not enforced.

### Payment status queries

Endpoint:

`GET /payments/:reference/status`

The mock returns the stored status for the original payment reference.

The status is stored as `pending` when the request is accepted and updated to its final value when asynchronous processing completes.

The final status is stored before callback delivery is attempted. Therefore, the status-query endpoint can still return the final outcome when callback delivery fails.

## 7. Normalized Payment Statuses

All three adapters normalize provider-specific responses into the following common status values:

| Normalized status | Meaning |
|---|---|
| `PAID` | The biller confirms successful payment |
| `REFUSED` | The biller definitively rejected the payment |
| `PENDING` | Processing is not yet complete |
| `UNAVAILABLE` | The biller cannot currently provide a definitive result |

A temporary communication failure or unavailable status must not cause PayLink to assume that the biller refused the payment.

A payment that remains `UNKNOWN` retains its held funds until a definitive outcome is established.

Status queries use the original payment reference and must never submit a second payment.

## 8. Configuration

The mock Compose overlay supports the following settings:

| Variable | Default | Purpose |
|---|---|---|
| `ELECTROCO_API_SECRET` | Local development secret | ElectroCo request signing |
| `BILLER_REQUEST_TIMEOUT_MS` | 10000 | HTTP timeout |
| `AQUACO_DELAY_MS` | 2500 | AquaCo delay |
| `TOPUPNET_CALLBACK_DELAY_MS` | 120000 | TopUpNet callback delay |
| `TOPUPNET_DUPLICATE_CALLBACKS` | false | Simulate duplicate callbacks |
| `TOPUPNET_CALLBACK_SECRET` | Unset | Optional PayLink callback authentication |
| `PAYLINK_PUBLIC_URL` | `http://app:3000` | Base URL used to build the callback URL |

Do not commit production credentials or real secrets.

## 9. Running the Compiled Adapter Smoke Test

First, rebuild the TypeScript application:

```powershell
npm run build
```

Make sure the Docker Compose stack is running.

Then configure the ElectroCo secret for the local smoke test:

```powershell
$env:ELECTROCO_API_SECRET = "local-only-electroco-secret"
```

Run the smoke test:

```powershell
node scripts/biller-mock-contract-smoke.cjs
```

The script exercises the compiled adapters using real HTTP requests to the local mock services.

The `--slow` option additionally checks the 12-second ElectroCo fixture against the configured biller timeout:

```powershell
node scripts/biller-mock-contract-smoke.cjs --slow
```

The current smoke script verifies the initial TopUpNet asynchronous acknowledgement. Its output does not by itself prove successful callback delivery or full end-to-end status recovery. Those scenarios should be verified separately.

## 10. Important Mock Limitations

- Payment status maps are held in memory. Restarting a mock server loses its stored payment history.
- The mock contracts are intended for assignment testing and local demonstrations.
- They do not establish compatibility with real ElectroCo, AquaCo or TopUpNet production APIs.
- TopUpNet callback delivery depends on the callback URL being reachable from the mock container.
- Status recovery must never trigger a second payment submission.
- A status query returning `PENDING` or `UNAVAILABLE` does not authorize an automatic refund.

These limitations are intentional boundaries of the local mock environment.