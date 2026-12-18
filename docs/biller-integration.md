# PayLink Biller Integration

**Status:** Adapter and mock-server contract checks completed; Payment Processing and TopUpNet callback handling remain separate work.

This document describes the current PayLink integration boundary for ElectroCo, AquaCo and TopUpNet, the project-owned mock HTTP contracts, local configuration, and the ElectroCo API v2 change.

> **Contract note:** The project brief specifies each biller's protocol and required behavior, but does not prescribe exact JSON property names, XML element names, signature header names or a signing algorithm. The concrete wire formats below are the documented, project-owned mock contracts used to verify the current adapters. They are not claims about a real provider's production API.

## 1. Architecture

The integration is implemented as an Adapter + Factory design:

1. `BillerClient` defines the common `inquire()` and `pay()` contract.
2. `BaseBillerClient` provides shared HTTP POST utilities, endpoint configuration, request timeouts and normalized transport/HTTP/protocol errors.
3. Each provider adapter translates PayLink's normalized request into the provider-specific protocol and maps the response back to normalized results:
   - `ElectroCoAdapter` — REST/JSON, API v2 signing and piaster conversion.
   - `AquaCoAdapter` — SOAP-style XML over HTTP.
   - `TopUpNetAdapter` — REST/JSON with an asynchronous acceptance response and callback normalization.
4. Each provider service delegates to its adapter and exposes the common `BillerProviderService` contract.
5. `BillerAdapterFactory` maps `BillerCode` values to provider services.
6. `BillerIntegrationService` is the internal entry point used by other PayLink modules. It exposes `inquire(billerCode, request)` and `pay(billerCode, request)`.

### Main source files

| Responsibility | File |
|---|---|
| Common provider contract | `src/biller-integration/clients/biller-client.interface.ts` |
| Shared HTTP, timeout and error handling | `src/biller-integration/clients/base-biller-client.ts` |
| Normalized errors | `src/biller-integration/clients/biller-client.errors.ts` |
| Provider identifier enum | `src/biller-integration/dto/biller-code.enum.ts` |
| Normalized inquiry contract | `src/biller-integration/dto/biller-inquiry.dto.ts` |
| Normalized payment and callback contracts | `src/biller-integration/dto/biller-payment.dto.ts` |
| ElectroCo adapter and API v2 mapping | `src/biller-integration/adapters/electroco.adapter.ts` |
| AquaCo XML adapter | `src/biller-integration/adapters/aquaco.adapter.ts` |
| TopUpNet asynchronous adapter | `src/biller-integration/adapters/topupnet.adapter.ts` |
| Factory | `src/biller-integration/biller-adapter.factory.ts` |
| Common internal integration entry point | `src/biller-integration/biller-integration.service.ts` |
| NestJS providers and exports | `src/biller-integration/biller-integration.module.ts` |
| Provider services | `src/biller-integration/services/` |

The current integration service is an internal NestJS service, not a public REST controller. The external provider endpoints below are called outbound by PayLink.

## 2. Provider endpoint contracts

The local mock servers expose the following HTTP endpoints. All three also expose `GET /health` for container health checks.

### ElectroCo — REST/JSON API v2

| Operation | Method and path | Purpose |
|---|---|---|
| Inquiry | `POST /api/v2/inquiry` | Look up a bill using the customer's meter number and service code. |
| Payment | `POST /api/v2/payments` | Submit a payment using an amount expressed in piasters. |

The mock requires an `X-Signature` header containing the hexadecimal HMAC-SHA256 digest of the exact serialized JSON request body, using `ELECTROCO_API_SECRET` as the key.

Inquiry request shape:

```json
{
  "api_version": 2,
  "request_ref": "PAYLINK-INQUIRY-REF",
  "service_code": "ELEC-01",
  "customer_fields": {
    "meterNumber": "123456789"
  }
}
```

Payment request shape:

```json
{
  "api_version": 2,
  "payment_ref": "PAYLINK-PAYMENT-REF",
  "service_code": "ELEC-01",
  "amount_piasters": "1234",
  "customer_fields": {
    "meterNumber": "123456789"
  }
}
```

The adapter converts the bill amount returned in piasters to an EGP decimal string with `Decimal`. For payment, it converts an EGP decimal string to an integer piaster string. Values with more than two decimal places are rejected. No JavaScript floating-point arithmetic is used for this conversion.

The project mock includes deterministic fixtures:

- `meterNumber = "SLOW-12S"` delays the response by 12 seconds.
- `meterNumber = "NOT-FOUND"` returns a meter-not-found result.
- `meterNumber = "METER-DECLINED"` makes the mock payment decline.

### AquaCo — SOAP-style XML over HTTP

| Operation | Method and path | Purpose |
|---|---|---|
| Inquiry | `POST /soap/inquiry` | Retrieve the water bill. |
| Payment | `POST /soap/payment` | Submit a payment. |

Requests use an XML SOAP-style envelope and the `SOAPAction` header. Customer fields are represented as repeated `Field` elements containing `Name` and `Value` children.

Example field representation:

```xml
<Field>
  <Name>AccountNumber</Name>
  <Value>987654321</Value>
</Field>
```

The project mock's standard bill amount is EGP 125.50. A payment above that bill amount returns `Status=Rejected`, `ErrorCode=OVERPAYMENT`, and a message. Equal or smaller payments are accepted. The mock's default response delay is 2,500 ms, within the brief's 2–4 second behavior.

### TopUpNet — REST/JSON asynchronous payment

| Operation | Method and path | Purpose |
|---|---|---|
| Payment acceptance | `POST /payments` | Accept a payment request and return an initial asynchronous acknowledgement. |
| Callback | Configured by the `callback_url` in the request | The mock later posts the final `success` or `failed` result to PayLink. |

The initial response is HTTP 202 with `status=accepted` and an external reference. The adapter normalizes this to `PENDING`.

The callback body uses these fields:

```json
{
  "paymentReference": "PAYLINK-PAYMENT-REF",
  "externalPaymentReference": "TOPUPNET-REF",
  "eventId": "TOPUPNET-EVENT-ID",
  "status": "success"
}
```

The adapter currently provides `normalizeCallback()` to validate and normalize a callback payload. **The PayLink callback controller, persistent event/callback storage, payment update and duplicate-callback protection are not yet implemented in the reviewed snapshot.** Until that receiver is implemented, the mock's callback delivery will not complete successfully. Do not describe asynchronous callback processing as end-to-end complete yet.

The mock can send duplicate callbacks by setting `TOPUPNET_DUPLICATE_CALLBACKS=true`. A phone number ending in `0000` produces a failed callback; other phone numbers produce success.

## 3. Environment configuration

The Compose overlay `docker-compose.billers.yml` supplies the internal Docker service URLs and local mock configuration.

| Variable | Current local value/default | Purpose |
|---|---|---|
| `ELECTROCO_BASE_URL` | `http://electroco-mock:4101` | ElectroCo mock base URL. |
| `ELECTROCO_INQUIRY_PATH` | `/api/v2/inquiry` | ElectroCo v2 inquiry path. |
| `ELECTROCO_PAYMENT_PATH` | `/api/v2/payments` | ElectroCo v2 payment path. |
| `ELECTROCO_API_SECRET` | `local-only-electroco-secret` | Shared local mock signing secret. Replace outside local development; do not commit real secrets. |
| `AQUACO_BASE_URL` | `http://aquaco-mock:4102` | AquaCo mock base URL. |
| `AQUACO_INQUIRY_PATH` | `/soap/inquiry` | AquaCo inquiry path. |
| `AQUACO_PAYMENT_PATH` | `/soap/payment` | AquaCo payment path. |
| `AQUACO_INQUIRY_SOAP_ACTION` | `Inquiry` | Inquiry `SOAPAction` header. |
| `AQUACO_PAYMENT_SOAP_ACTION` | `Payment` | Payment `SOAPAction` header. |
| `TOPUPNET_BASE_URL` | `http://topupnet-mock:4103` | TopUpNet mock base URL. |
| `TOPUPNET_PAYMENT_PATH` | `/payments` | TopUpNet payment path. |
| `BILLER_REQUEST_TIMEOUT_MS` | `10000` | Shared outbound request timeout in milliseconds. |
| `AQUACO_DELAY_MS` | `2500` | AquaCo mock response delay. |
| `TOPUPNET_CALLBACK_DELAY_MS` | `120000` | TopUpNet mock callback delay (2 minutes). |
| `TOPUPNET_DUPLICATE_CALLBACKS` | `false` | When true, the mock sends the same callback event twice. |

The base client also supports path overrides for each provider. If a provider base URL is absent, it raises a `BillerConfigurationError`. Timeout values that are missing or invalid fall back to 10,000 ms.

## 4. Run the local mock environment

From the repository root:

```powershell
docker compose -f docker-compose.yml -f docker-compose.billers.yml config --services
docker compose -f docker-compose.yml -f docker-compose.billers.yml up -d --build
docker compose -f docker-compose.yml -f docker-compose.billers.yml ps
```

Expected services: `db`, `app`, `electroco-mock`, `aquaco-mock`, and `topupnet-mock`.

Health checks:

```powershell
Invoke-RestMethod http://localhost:4101/health
Invoke-RestMethod http://localhost:4102/health
Invoke-RestMethod http://localhost:4103/health
```

Build PayLink and run the adapter-to-mock contract smoke test:

```powershell
npm run build
$env:ELECTROCO_API_SECRET = "local-only-electroco-secret"
node scripts/biller-mock-contract-smoke.cjs
```

Run the slow ElectroCo timeout check:

```powershell
node scripts/biller-mock-contract-smoke.cjs --slow
```

The verified slow check uses the 12-second ElectroCo fixture and the default 10-second PayLink timeout. It confirms the adapter throws `BillerTimeoutError`. Payment Processing must later map that timeout to the `Unknown` payment state and retain the wallet hold; the adapter itself does not own payment states or wallet balances.

## 5. Error and timeout behavior

`BaseBillerClient` normalizes shared transport behavior:

- Missing or invalid provider endpoint configuration produces `BillerConfigurationError`.
- Fetch timeout/abort produces `BillerTimeoutError`.
- Network failures produce `BillerTransportError`.
- Non-2xx HTTP responses produce `BillerHttpError` with provider, status and response body context.
- Empty or malformed response bodies produce `BillerProtocolError`.

Each adapter then normalizes provider-specific business statuses and response fields. For example, AquaCo's `OVERPAYMENT` response becomes a normalized `FAILED` payment result with its response code and message.

The timeout exception is only the integration-layer signal. The required payment outcome (`Unknown`, customer-facing processing response and retained funds hold) belongs in Payment Processing and is not satisfied by the adapter timeout test alone.

## 6. ElectroCo API v2 change request

The brief's change request requires ElectroCo-specific field-name changes, amount conversion from pounds to piasters, and signing every request. The implementation keeps these changes inside `ElectroCoAdapter`:

- Adds `api_version: 2` and the v2 request field names (`request_ref`, `payment_ref`, `service_code`, `customer_fields`).
- Sends `amount_piasters` as an integer string.
- Uses `Decimal` to convert EGP to piasters and piasters to EGP.
- Signs the exact JSON payload with HMAC-SHA256 and sends the digest in `X-Signature`.
- Requires `ELECTROCO_API_SECRET` and fails fast when it is missing.

The current source-tree review identifies the following v2-specific implementation and verification touchpoints:

| Role | File |
|---|---|
| Production adapter logic | `src/biller-integration/adapters/electroco.adapter.ts` |
| Adapter unit tests | `tests/electroco.adapter.spec.ts` |
| ElectroCo mock contract | `mock-billers/electroco/server.js` |
| ElectroCo mock container | `mock-billers/electroco/Dockerfile` |
| Compose URL/secret wiring | `docker-compose.billers.yml` |
| Real HTTP contract smoke test | `scripts/biller-mock-contract-smoke.cjs` |

**Git-verified changed-file list:** The ZIP snapshot used for this review does not include `.git`, so it cannot establish the exact commit-range file list. Before submitting the change-request report, run these commands in the actual repository and use the output from the commit (or commit range) that introduced the ElectroCo v2 change:

```powershell
# Find commits that touched the ElectroCo adapter.
git log --follow --oneline -- src/biller-integration/adapters/electroco.adapter.ts

# After identifying the relevant v2 commit, list every file changed by it.
git show --format= --name-status <V2_COMMIT_HASH>

# If the v2 change spans a commit range, compare the baseline and final v2 commit.
git diff --name-status <BASELINE_COMMIT>..<V2_COMMIT>
```

For the change-request evidence, also show that files outside the Integration adapter/mock/test/config scope were unchanged in that commit range. Do not claim the table above is the exact Git diff until it has been checked against the local Git history.

## 7. Current verification and remaining integration work

The following checks have been run successfully against the project-owned Docker mocks:

- ElectroCo v2 signed inquiry; piasters normalized to EGP 125.50.
- ElectroCo v2 payment; EGP converted to piasters and request signed.
- AquaCo SOAP-style inquiry; XML response normalized.
- AquaCo overpayment rejected with `OVERPAYMENT`.
- TopUpNet immediate `accepted` response normalized to `PENDING`.
- ElectroCo 12-second response exceeded the configured timeout and produced `BillerTimeoutError`.

Remaining work before calling the overall integration workflow complete:

1. Add the TopUpNet callback HTTP receiver in PayLink.
2. Persist callback/event identifiers and make duplicate callbacks idempotent.
3. Connect callback outcomes to a persisted Payment and the payment state machine.
4. Connect integration metadata selected from Biller Catalog to `BillerIntegrationService` (the DTOs already carry `externalServiceCode`).
5. Verify the payment workflow keeps wallet funds held on timeout and releases them on a confirmed failure.

The adapter package and mock smoke tests are an integration foundation; they do not by themselves complete Payment Processing or the full eight hard-case acceptance suite.
