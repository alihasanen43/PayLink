# Notifications and Reconciliation

## 1. Responsibilities and module boundaries

Notifications and Reconciliation are separate modules that consume durable payment events.

- **Notifications** records delivery attempts and processes customer-facing payment messages. It does not modify payment states or wallet balances.
- **Reconciliation** maintains a payment projection, compares it with biller settlement files, and identifies discrepancies or possible resolutions.
- **Payment Processing** remains the owner of payment-state transitions and financial postings. Reconciliation sends proposed outcomes to Payment Processing instead of changing payment or wallet records directly.

The modules communicate through the PostgreSQL transactional outbox and the separate worker process. The architecture and communication decisions are described in `docs/adr/ADR-001-modular-monolith.md` and `docs/adr/ADR-002-module-communication.md`.

## 2. Local operation

Start the API, database and worker:

```bash
docker compose up -d --build --wait
```

To include all three mock billers:

```bash
docker compose -f docker-compose.yml -f docker-compose.billers.yml up -d --build --wait
```

Check the containers:

```bash
docker compose ps
```

The API health endpoint is `http://localhost:3000/health`. OpenAPI documentation is available at `/api` in the local configuration.

The worker runs as a separate container. It processes available event jobs, writes a heartbeat for its health check, and invokes the nightly reconciliation scheduler.

## 3. API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/notifications/customers/:customerId` | Lists recent notification delivery results for a customer |
| `POST` | `/reconciliation/settlements` | Stores a settlement file and queues its first reconciliation run |
| `POST` | `/reconciliation/settlements/:fileId/runs` | Queues another run for an existing file |
| `GET` | `/reconciliation/runs` | Lists recent reconciliation runs |
| `GET` | `/reconciliation/runs/:runKey` | Returns a completed run and its discrepancies |

### Settlement submission example

```json
{
  "fileReference": "electroco-2026-12-18",
  "billerCode": "ELECTROCO",
  "settlementDate": "2026-12-18",
  "complete": true,
  "records": [
    {
      "reference": "PAY-001",
      "amount": "125.50",
      "outcome": "RECEIVED"
    }
  ]
}
```

Each settlement record has a payment reference, an amount with two decimal places, and an outcome of `RECEIVED` or `NOT_RECEIVED`.

The first submission returns a `fileId`. That ID is also used as the first run key. A requested rerun receives a new run key.

Processing is asynchronous. The report may not be available immediately; query the run endpoint after the worker has processed the job.

A settlement file reference must be unique for its biller.

## 4. Durable payment-event flow

When Payment Processing changes a payment state, it writes a versioned payment snapshot to the event outbox through `EventBus.publishPayment`.

The snapshot includes:

- Payment ID and payment reference.
- Biller code and bill amount.
- Cairo business settlement date.
- Customer ID and available contact details.
- Payment status and event version.

The outbox event key is based on the payment ID and version:

```text
payment:{paymentId}:{version}
```

The `payment.updated` event creates independent jobs for:

```text
notifications.payment
reconciliation.payment
```

The event and its subscriber jobs are inserted through the same database transaction as the owning payment update. This prevents a committed payment change from being separated from its durable event record.

The Reconciliation handler stores the latest payment snapshot in `reconciliation_payment`. Older versions cannot overwrite newer versions.

## 5. Notification processing

`NotificationHandler` processes payment events with the following statuses:

- `Completed`: sends a payment-completed message.
- `Failed`: sends a payment-failed message.
- `Refunded`: sends a payment-failed message after the final refund state.
- `Unknown` and `Rejected`: retained in the reconciliation projection but do not generate customer notifications.

The handler records notification status and delivery attempts in the notification tables. It uses the event key and channel to avoid creating duplicate notification records when an event is replayed.

The current handler attempts SMS and PUSH delivery for eligible events and adds EMAIL when an email address is present.

### Provider and retry behavior

`NotificationProvider` is currently a local demonstration provider. It does not connect to an external SMS, email or push service.

Set the following environment variable on the worker to simulate a provider failure:

```env
NOTIFICATION_SIMULATE_FAILURE=SMS
```

Supported simulated failure values include `SMS`, `PUSH` and `EMAIL`.

The worker retries failed event jobs up to four attempts in total: the original attempt plus three retries. Retry delays increase with the attempt number. A notification is marked `UNDELIVERED` after its fourth failed attempt.

Already delivered channels are skipped when an event is retried.

**Current limitation:** the payment-event publisher populates phone and email fields but does not currently populate `pushToken`. The notification handler still attempts PUSH delivery, and the local provider rejects an empty destination. Therefore, the push-delivery path is not fully integrated yet. External notification delivery also remains outside the current implementation.

## 6. Reconciliation processing

Reconciliation has two event handlers:

- `reconciliation.payment`: updates the stored payment projection when a newer payment event arrives.
- `reconciliation.run`: compares a stored settlement file against the payment projection.

The comparison uses the biller code and settlement date to select the relevant payment snapshots.

The comparison logic is implemented in `src/reconciliation/compare-settlement.ts`.

It detects:

| Difference | Meaning |
|---|---|
| `DUPLICATE_LINE` | The settlement file contains the same payment reference more than once |
| `UNKNOWN_REFERENCE` | The file contains a reference that is not present in the payment projection |
| `AMOUNT_MISMATCH` | The biller amount differs from the payment amount |
| `STATUS_MISMATCH` | The biller outcome conflicts with the recorded payment status |
| `MISSING_FROM_FILE` | A completed payment is missing from a file marked complete |

Amounts are compared using decimal arithmetic rather than floating-point equality.

### Complete and partial settlement files

The `complete` field is important:

- A partial file can identify mismatches and resolve an `Unknown` payment when a matching record with the same amount is present.
- A partial file must not resolve an `Unknown` payment merely because its reference is absent.
- A complete file may resolve a missing `Unknown` payment as `NOT_RECEIVED`.
- A completed payment missing from a complete file is reported as `MISSING_FROM_FILE`.

Only mark a file complete when it covers the entire biller settlement day. Otherwise, missing records could be interpreted incorrectly.

## 7. Reconciliation outcomes and Payment Processing

Reconciliation does not directly update payment states or wallet balances.

When a settlement comparison identifies a valid resolution candidate for an `Unknown` payment, it writes a `reconciliation.result` event to the outbox.

A candidate is produced only when the payment reference and amount match. The outcome is either:

- `RECEIVED`: the biller confirms receipt of the payment.
- `NOT_RECEIVED`: the biller confirms that it did not receive the payment.

For a complete file, an `Unknown` payment missing from the file can also produce a `NOT_RECEIVED` candidate.

`ReconciliationResultConsumer` in Payment Processing polls unacknowledged results. It applies the outcome through `PaymentsService.applyBillerOutcome`:

| Reconciliation outcome | Payment Processing outcome |
|---|---|
| `RECEIVED` | `SUCCESS` |
| `NOT_RECEIVED` | `FAILED`, followed by the normal failure/refund handling |

A result is acknowledged only after the payment operation succeeds. If application fails, the result remains unacknowledged and can be retried on a later poll.

Payment-row locking, state guards and wallet operation keys protect against duplicate or concurrent processing.

The result consumer polls at the interval configured by `PAYMENT_RECONCILIATION_POLL_MS`, which defaults to 30 seconds.

## 8. Nightly scheduling

`NightlyScheduler` checks for stored settlement files once per minute through the worker process.

After 00:15 Africa/Cairo time, it schedules one reconciliation run for each stored file whose settlement date has passed and which has not already been scheduled.

The scheduler records the file in `reconciliation_schedule` to prevent repeated nightly scheduling.

A manual rerun can still be requested through the reconciliation API after delayed payment events have arrived.

## 9. Worker behavior and reliability

`EventWorker` claims one available event job at a time using PostgreSQL row locks and `SKIP LOCKED`.

It supports:

- Pending jobs whose availability time has arrived.
- Recovery of processing jobs whose two-minute lease has expired.
- Independent dispatch to notification and reconciliation handlers.
- Retry scheduling after handler failures.
- A terminal failed status after four attempts.

The worker's heartbeat is used by the Docker health check. A stopped worker leaves jobs stored in PostgreSQL for later processing when the worker is available again.

Delivery is at least once, not exactly once. The notification handler's idempotency records and the reconciliation projection's version check help make replay safe.

## 10. Tests and verification

Relevant automated tests include:

| Test file | What it covers |
|---|---|
| `tests/event-bus.spec.ts` | Transactional outbox and independent subscriber jobs |
| `tests/event-worker.spec.ts` | Job claiming, dispatch, retry behavior and malformed/empty job results |
| `tests/notification.handler.spec.ts` | Notification retry handling, final failure messages and replay of delivered notifications |
| `tests/reconciliation.compare.spec.ts` | Settlement comparison, duplicate lines, amount mismatches, missing records and resolution candidates |
| `tests/reconciliation-result.consumer.spec.ts` | Applying settlement outcomes and acknowledging only after successful payment processing |

Run the full test suite with:

```bash
npm test -- --runInBand
```

The unit tests verify the individual comparison, notification and event-consumer behaviors. A full demonstration should additionally show a payment event being projected, a settlement file being submitted, a reconciliation report being produced, and a valid result being applied by Payment Processing.

## 11. Known limitations

- The notification provider is a local simulator; real external delivery providers are not connected.
- Push tokens are not currently propagated into the payment-event snapshot, so PUSH delivery is not fully integrated.
- A settlement file's `complete` flag is supplied by the caller; the system does not independently verify that the file covers the entire biller settlement day.
- Reconciliation currently loads the relevant payment snapshots and settlement records for comparison. Large settlement files need further performance measurement and potentially batch processing.
- No final retention policy has been agreed for old event, notification, settlement and reconciliation records.
- The worker and API depend on the same PostgreSQL database. Database backup and recovery remain deployment responsibilities.

## 12. Relationship to biller status re-query

Settlement-based reconciliation is separate from direct biller status re-query.

The direct re-query capability is connected in Payment Processing through `BILLER_STATUS_PORT`, which is bound to `BillerIntegrationService`. It asks a provider about the original payment reference when a payment remains `UNKNOWN`.

Reconciliation instead compares the biller's settlement file against the payment projection. Both mechanisms can propose a definitive outcome, but Payment Processing remains the single owner of applying that outcome and updating wallet balances.

Provider-specific status-query details are documented in `docs/biller-integration.md`.