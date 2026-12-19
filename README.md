# PayLink project-owned biller mock servers

This patch adds three runnable mock billers and a Docker Compose overlay. It does not alter the app's existing `docker-compose.yml`; use the overlay file alongside it.

## Why these wire contracts exist

The project brief specifies each provider's protocol and required behavior, but it does not provide exact JSON property names, XML element names, signature header names, or cryptographic algorithms. The adapters already in this repository use the wire shapes implemented here. These mocks therefore define a **project-owned, documented contract** for exercising those adapters. They are not claims about any real external provider API.

## Start

From the repository root:

```powershell
docker compose -f docker-compose.yml -f docker-compose.billers.yml config --services
docker compose -f docker-compose.yml -f docker-compose.billers.yml up -d --build
docker compose -f docker-compose.yml -f docker-compose.billers.yml ps
```

Expected additional services: `electroco-mock`, `aquaco-mock`, and `topupnet-mock`.

Health checks:

```powershell
Invoke-RestMethod http://localhost:4101/health
Invoke-RestMethod http://localhost:4102/health
Invoke-RestMethod http://localhost:4103/health
```

## Project-owned mock contracts

### ElectroCo v2 (REST/JSON, default fast response)

- `POST /api/v2/inquiry`
- `POST /api/v2/payments`
- Requires `X-Signature`, an HMAC-SHA256 hex digest of the exact raw JSON request body, using `ELECTROCO_API_SECRET`.
- Requests must include `api_version: 2`; inquiry uses `request_ref`, `service_code`, `customer_fields.meterNumber`; payment uses `payment_ref`, `service_code`, `amount_piasters` as an integer string, and `customer_fields`.
- Inquiry returns the bill amount as piasters (`12550` = EGP 125.50).
- Payment responds immediately with `paid` unless the deterministic test meter `METER-DECLINED` is supplied.
- Deterministic timeout fixture: `customer_fields.meterNumber = "SLOW-12S"` delays the response by 12 seconds. With the default 10-second PayLink timeout this should throw `BillerTimeoutError`; Payment Processing must later map that to `Unknown` while retaining the hold.
- `NOT-FOUND` returns a meter-not-found response.

### AquaCo (SOAP-style XML/HTTP, default 2.5-second response)

- `POST /soap/inquiry`
- `POST /soap/payment`
- Requires XML request body and uses the configured `SOAPAction` values.
- Accepts the adapter's `<Field><Name>...</Name><Value>...</Value></Field>` field representation.
- Bill amount fixture is EGP 125.50.
- Payments above EGP 125.50 return `Status=Rejected`, `ErrorCode=OVERPAYMENT`, and a clear message. Equal or smaller payments are accepted.
- `AQUACO_DELAY_MS` can tune the delay within the brief's 2–4 second behavior (default 2500).

### TopUpNet (REST/JSON, asynchronous)

- `POST /payments`
- Immediately responds HTTP 202 with `status=accepted` and an external reference.
- Sends a callback after `TOPUPNET_CALLBACK_DELAY_MS` (default 120000 ms / 2 minutes) to the request's `callback_url`.
- Callback fields are `paymentReference`, `externalPaymentReference`, `eventId`, and `status` (`success` or `failed`).
- A `phoneNumber` ending in `0000` produces a failed callback; other phone numbers produce success.
- Set `TOPUPNET_DUPLICATE_CALLBACKS=true` to send the same callback event twice for duplicate-callback handling tests.

## Notes / current limitations

- The TopUpNet callback receiver is not yet implemented in the PayLink app snapshot used to prepare this patch. Until that route exists, the mock will log a callback delivery error/HTTP 404. The mock is ready to exercise it once Payment Processing adds the callback endpoint and persistent deduplication.
- ElectroCo's HMAC-SHA256 and `X-Signature` are choices for this project-owned mock contract, because the brief only says that requests must be signed; it does not prescribe a specific algorithm/header.
- These mocks deliberately do not implement Payment Processing, wallet holds, notification delivery, reconciliation, or callback persistence.
- The app does not depend on mock health to start. A provider outage therefore does not prevent the main application from starting; individual provider calls fail independently.

## Exercise the actual compiled PayLink adapters against the mocks

After rebuilding the app locally so `dist/` is current and starting the Compose overlay, run from the repository root:

```powershell
npm run build
$env:ELECTROCO_API_SECRET = "local-only-electroco-secret"
node scripts/biller-mock-contract-smoke.cjs
```

The script imports the compiled adapter classes from `dist/` and uses real HTTP requests to the three containers (not a mocked `fetch`). It verifies ElectroCo inquiry/payment and signature, AquaCo inquiry and overpayment rejection, and TopUpNet's immediate asynchronous acknowledgement. Add `--slow` to test the 12-second ElectroCo mock response against the default 10-second client timeout:

```powershell
node scripts/biller-mock-contract-smoke.cjs --slow
```

If you override `ELECTROCO_API_SECRET` in your Compose `.env`, set the same value in the PowerShell environment before running the smoke script. The TopUpNet final callback is intentionally not asserted yet because the PayLink callback receiver is part of the upcoming Payment Processing work.

## Notifications and reconciliation

See [Member 4 delivery plan](docs/member-4-plan.md), [module operation](docs/notifications-reconciliation.md) and [architecture quality analysis](docs/architecture-quality.md). The Compose stack includes a separate event worker. Payment event integration and real notification delivery still require team coordination.
## Member 1: accounts and wallet API

The accounts API registers BASIC customer accounts and initializes their EGP
wallets. The wallet API exposes balance, transaction history, top-up, refund-review,
and daily-paid-total routes; the fee API exposes `GET /fees/quote`. Swagger
lists these routes at `/api-docs` when enabled.

From a clean clone, run these two commands to install dependencies and start
the app with PostgreSQL:

```powershell
npm ci
docker compose up -d --build
```

Agent creation (`POST /accounts/agents`), verification upgrades
(`PATCH /accounts/{id}/verify`), account block/unblock, refund review, and
daily-paid-total reporting require the `x-admin-key` header. The app process
must receive a unique `ADMIN_API_KEY`; the example file intentionally leaves
it blank. The main-branch deployment job injects the repository secret through
a temporary Compose override.
Swagger is enabled by default outside production. Set `SWAGGER_ENABLED=true` to
enable it in production.
