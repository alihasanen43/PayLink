# PayLink Biller Integration

**Status:** Three provider adapters, asynchronous callback handling and payment status-query operations are implemented.

This document describes the Biller Integration architecture, the project-owned mock contracts for ElectroCo, AquaCo and TopUpNet, configuration, error handling and the ElectroCo API v2 change.

> **Contract note:** The project brief specifies the billers' protocols and required behavior, but does not prescribe exact JSON fields, XML element names, signature headers or signing algorithms. The wire formats described here are project-owned mock contracts, not claims about real providers' production APIs.

## 1. Architecture

Biller Integration uses the Adapter and Factory patterns to isolate provider-specific communication from the rest of PayLink.

The integration flow is:

1. `BillerClient` defines the common provider operations: inquiry, payment and payment status query.
2. `BaseBillerClient` provides shared HTTP utilities, timeout handling, error normalization and payment-status normalization.
3. Each provider adapter implements its own protocol and response mapping.
4. Provider services delegate operations to their respective adapters and implement `BillerProviderService`.
5. `BillerAdapterFactory` selects a provider service using `BillerCode`.
6. `BillerIntegrationService` exposes inquiry, payment and status-query operations to other application modules.
7. Payment Processing uses the `BILLER_GATEWAY` and `BILLER_STATUS_PORT` interfaces to communicate with Biller Integration.

### Provider adapters

| Adapter | Protocol | Responsibilities |
|---|---|---|
| `ElectroCoAdapter` | REST / JSON | API v2 fields, request signing, piaster conversion and status queries |
| `AquaCoAdapter` | SOAP-style XML over HTTP | XML construction, response parsing, overpayment handling and status queries |
| `TopUpNetAdapter` | REST / JSON | Asynchronous payment acceptance, status queries and callback normalization |

### Main source files

| Responsibility | File |
|---|---|
| Common provider contract | `src/biller-integration/clients/biller-client.interface.ts` |
| Shared HTTP and error handling | `src/biller-integration/clients/base-biller-client.ts` |
| Normalized integration errors | `src/biller-integration/clients/biller-client.errors.ts` |
| Provider identifiers | `src/biller-integration/dto/biller-code.enum.ts` |
| Inquiry DTOs | `src/biller-integration/dto/biller-inquiry.dto.ts` |
| Payment and callback DTOs | `src/biller-integration/dto/biller-payment.dto.ts` |
| ElectroCo adapter | `src/biller-integration/adapters/electroco.adapter.ts` |
| AquaCo adapter | `src/biller-integration/adapters/aquaco.adapter.ts` |
| TopUpNet adapter | `src/biller-integration/adapters/topupnet.adapter.ts` |
| Factory | `src/biller-integration/biller-adapter.factory.ts` |
| Integration entry point | `src/biller-integration/biller-integration.service.ts` |
| Provider services | `src/biller-integration/services/` |
| Module registration | `src/biller-integration/biller-integration.module.ts` |
| Payment integration ports | `src/payment-processing/ports.ts` |

The integration service is an internal NestJS service. It does not expose a public biller-management REST controller; it makes outbound requests to the configured mock services.

## 2. ElectroCo — REST / JSON API v2

**Mock address:** `http://electroco-mock:4101`

### Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Health check |
| POST | `/api/v2/inquiry` | Bill inquiry |
| POST | `/api/v2/payments` | Submit a payment |
| POST | `/api/v2/payments/status` | Query an existing payment |

### Request signing

Every ElectroCo request requires the `X-Signature` header.

The project mock verifies an HMAC-SHA256 hexadecimal signature calculated from the exact serialized JSON request body using `ELECTROCO_API_SECRET`.

### Inquiry request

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

The response amount is expressed in integer piasters. For example, `12550` represents EGP 125.50.

The adapter uses `decimal.js` to normalize the amount into an EGP decimal string.

### Payment request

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

The adapter converts EGP amounts to integer piasters. Amounts with more than two decimal places are rejected before sending the request.

### Payment status request

`POST /api/v2/payments/status`

```json
{
  "api_version": 2,
  "payment_ref": "PAYLINK-PAYMENT-REF"
}
```

This request is also signed using `X-Signature`.

The mock returns the recorded status for the original payment reference. It does not submit another payment.

### Test scenarios

| Meter number | Expected behavior |
|---|---|
| `123456789` | Successful payment |
| `NOT-FOUND` | Inquiry returns meter-not-found response |
| `METER-DECLINED` | Payment is refused |
| `SLOW-12S` | Payment processing takes 12 seconds |

The slow fixture is used to test PayLink's 10-second timeout and subsequent payment-status recovery.

## 3. AquaCo — SOAP-style XML over HTTP

**Mock address:** `http://aquaco-mock:4102`

### Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Health check |
| POST | `/soap/inquiry` | Water bill inquiry |
| POST | `/soap/payment` | Water bill payment |
| POST | `/soap/payment-status` | Query an existing payment |

### XML format

Requests use a SOAP-style XML envelope and the configured `SOAPAction` header.

Customer fields use repeated `Field` elements containing `Name` and `Value` elements.

The adapter escapes XML special characters and normalizes the provider's XML response.

### Payment behavior

The mock's standard bill amount is EGP 125.50.

| Scenario | Outcome |
|---|---|
| Valid amount below the bill | Accepted |
| Exact bill amount | Accepted |
| Amount above the bill | Rejected with `OVERPAYMENT` |
| Invalid monetary amount | Rejected |

The default mock response delay is 2,500 ms, within the 2–4 second behavior described in the assignment brief.

### Payment status request

`POST /soap/payment-status`

The request carries the original payment reference in the `PaymentReference` field.

The configured SOAP action is `PaymentStatus`.

The mock returns the saved payment status:

- `Pending` while processing.
- `Paid` after success.
- `Rejected` after a definitive refusal.
- `Unavailable` if no status is recorded for the reference.

## 4. TopUpNet — REST / JSON Asynchronous Integration

**Mock address:** `http://topupnet-mock:4103`

### Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Health check |
| POST | `/payments` | Submit an asynchronous payment |
| GET | `/payments/:reference/status` | Query an existing payment |

### Initial payment response

TopUpNet immediately responds with HTTP 202 and an `accepted` status.

This means the request has been received, not that the payment has completed. PayLink therefore normalizes the initial result to `PENDING`.

### Callback delivery

The mock sends a callback to the URL supplied in the payment request.

The PayLink receiver is:

`POST /callbacks/topupnet`

The callback includes:

```json
{
  "paymentReference": "PAYLINK-PAYMENT-REF",
  "externalPaymentReference": "TOPUPNET-REF",
  "eventId": "TOPUPNET-EVENT-ID",
  "status": "success"
}
```

The final status may be `success` or `failed`.

The receiver:

- Validates the callback payload.
- Optionally verifies `X-Callback-Token` when `TOPUPNET_CALLBACK_SECRET` is configured.
- Normalizes the callback through `TopUpNetService`.
- Persists callback records and fingerprints.
- Ignores duplicate callback deliveries.
- Applies valid payment outcomes through Payment Processing.
- Flags contradictory callback outcomes for support review.

### Payment status recovery

The status endpoint uses the original reference:

`GET /payments/:reference/status`

The TopUpNet mock records an initial `pending` result and updates it when asynchronous processing finishes.

It stores the final result before attempting callback delivery. This allows status queries to recover the result even when callback delivery fails.

The status adapter maps provider results into the shared application statuses.

## 5. Common Payment Status Contract

All three adapters normalize provider-specific responses into:

| Status | Meaning |
|---|---|
| `PAID` | The provider confirms that the payment succeeded |
| `REFUSED` | The provider confirms that the payment was rejected |
| `PENDING` | The provider is still processing the payment |
| `UNAVAILABLE` | The provider cannot currently provide a definitive answer |

The shared type is declared in:

`src/biller-integration/clients/biller-client.interface.ts`

`BaseBillerClient` performs the common status normalization and temporary transport-failure handling.

Temporary communication failures must not be interpreted as definitive payment refusal.

### Payment Processing connection

`BillerIntegrationService.queryStatus()` selects the correct provider service through `BillerAdapterFactory`.

`PaymentProcessingModule` registers this service as the implementation of `BILLER_STATUS_PORT`.

`RequeryService` uses the original payment reference to retrieve the provider's result.

- `PAID` resolves the payment as Completed.
- `REFUSED` resolves the payment as Failed, followed by the required hold release.
- `PENDING` leaves the payment Unknown.
- `UNAVAILABLE` leaves the payment Unknown.

Unknown payments retain their held funds until a definitive outcome is available. Status queries never submit another payment request.

## 6. Shared Error and Timeout Handling

The base client defines normalized error types:

| Error | Meaning |
|---|---|
| `BillerConfigurationError` | Missing or invalid provider configuration |
| `BillerTimeoutError` | Request exceeded the configured timeout |
| `BillerTransportError` | Network or transport failure |
| `BillerHttpError` | Non-success HTTP response |
| `BillerProtocolError` | Invalid or unexpected provider response |
| `BillerOperationNotSupportedError` | Provider does not support the requested operation |

The default outbound request timeout is 10,000 ms.

Temporary transport failures, timeouts and selected temporary HTTP failures during a status query are normalized to `UNAVAILABLE`. Unexpected protocol errors remain errors so that invalid provider responses are not silently accepted.

The integration layer reports provider outcomes. Payment Processing owns the payment state machine, wallet holds, refunds and final financial decisions.

## 7. Configuration

The main configuration is supplied by `docker-compose.billers.yml` and environment variables.

| Variable | Purpose |
|---|---|
| `ELECTROCO_BASE_URL` | ElectroCo mock base URL |
| `ELECTROCO_INQUIRY_PATH` | ElectroCo inquiry path |
| `ELECTROCO_PAYMENT_PATH` | ElectroCo payment path |
| `ELECTROCO_STATUS_PATH` | Optional ElectroCo status-query path override |
| `ELECTROCO_API_SECRET` | Local ElectroCo signing secret |
| `AQUACO_BASE_URL` | AquaCo mock base URL |
| `AQUACO_INQUIRY_PATH` | AquaCo inquiry path |
| `AQUACO_PAYMENT_PATH` | AquaCo payment path |
| `AQUACO_STATUS_PATH` | AquaCo status-query path |
| `AQUACO_INQUIRY_SOAP_ACTION` | AquaCo inquiry SOAP action |
| `AQUACO_PAYMENT_SOAP_ACTION` | AquaCo payment SOAP action |
| `AQUACO_STATUS_SOAP_ACTION` | AquaCo status SOAP action |
| `TOPUPNET_BASE_URL` | TopUpNet mock base URL |
| `TOPUPNET_PAYMENT_PATH` | TopUpNet payment path |
| `TOPUPNET_STATUS_PATH` | TopUpNet status-query collection path |
| `BILLER_REQUEST_TIMEOUT_MS` | Shared provider request timeout |
| `AQUACO_DELAY_MS` | AquaCo mock processing delay |
| `TOPUPNET_CALLBACK_DELAY_MS` | TopUpNet callback delay |
| `TOPUPNET_DUPLICATE_CALLBACKS` | Enables duplicate callback simulation |
| `TOPUPNET_CALLBACK_SECRET` | Optional callback authentication secret |

The local Compose configuration supplies internal Docker service URLs for the three mock billers. Do not commit real credentials or production secrets.

## 8. Running the Mock Environment

From the repository root:

```powershell
docker compose -f docker-compose.yml -f docker-compose.billers.yml up -d --build
```

Check services:

```powershell
docker compose -f docker-compose.yml -f docker-compose.billers.yml ps
```

Check mock health:

```powershell
Invoke-RestMethod http://localhost:4101/health
Invoke-RestMethod http://localhost:4102/health
Invoke-RestMethod http://localhost:4103/health
```

Build the TypeScript application:

```powershell
npm run build
```

Run the existing adapter-to-mock smoke test:

```powershell
$env:ELECTROCO_API_SECRET = "local-only-electroco-secret"
node scripts/biller-mock-contract-smoke.cjs
```

Run the slow ElectroCo timeout fixture:

```powershell
node scripts/biller-mock-contract-smoke.cjs --slow
```

The recorded smoke-test results confirm ElectroCo signing and piaster conversion, AquaCo XML inquiry and overpayment handling, TopUpNet initial asynchronous acceptance, and the ElectroCo timeout fixture.

The current smoke script does not by itself prove full end-to-end TopUpNet callback delivery or successful ElectroCo status recovery. Those scenarios require separate tests using a real PayLink payment and its original payment reference.

## 9. Testing

The related unit and integration tests include:

- `tests/electroco.adapter.spec.ts`
- `tests/aquaco.adapter.spec.ts`
- `tests/topupnet.adapter.spec.ts`
- `tests/electroco.service.spec.ts`
- `tests/aquaco.service.spec.ts`
- `tests/topupnet.service.spec.ts`
- `tests/biller-adapter.factory.spec.ts`
- `tests/biller-callback.service.spec.ts`
- `tests/payments.async.spec.ts`
- `tests/requery.service.spec.ts`

The project test suite also includes PostgreSQL-backed tests for payment lifecycle, idempotency, concurrent wallet operations, callbacks and re-query handling.

Dedicated tests for the new status-query methods should verify all four normalized outcomes for each adapter, including a temporary network failure and an invalid provider response.

## 10. Known Limitations

- Mock payment-status records are stored in memory and are lost when the corresponding mock server restarts.
- Mock endpoint formats are project-defined and are not evidence of compatibility with actual provider production APIs.
- Local SMS, email and push delivery is simulated.
- AquaCo currently uses regular-expression-based XML parsing; complex production XML should be handled with a dedicated XML parser.
- Full end-to-end callback delivery and status recovery should be verified separately from adapter-level smoke tests.

These limitations describe the boundary between the academic mock environment and a production bill-payment integration.