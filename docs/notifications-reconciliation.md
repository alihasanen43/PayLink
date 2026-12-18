# Notifications and reconciliation

## Local operation

Run the API, database and worker with docker compose up -d --build --wait.
Add -f docker-compose.yml -f docker-compose.billers.yml before up to include
the three mock billers. Check docker compose ps and
http://localhost:3000/health. OpenAPI is available at /api in the local
configuration.

## API

* GET /notifications/customers/:customerId lists recent delivery results.
* POST /reconciliation/settlements stores a settlement file and queues a run.
* POST /reconciliation/settlements/:fileId/runs queues another run.
* GET /reconciliation/runs lists recent runs.
* GET /reconciliation/runs/:runKey returns a run and its differences.

Example settlement body

~~~json
{
  "fileReference": "electroco-2026-12-18",
  "billerCode": "ELECTROCO",
  "settlementDate": "2026-12-18",
  "complete": true,
  "records": [
    { "reference": "PAY-001", "amount": "125.50", "outcome": "RECEIVED" }
  ]
}
~~~

The API returns a file ID. The first run key equals that ID. A rerun returns
its own run key. A report becomes available after the worker processes it. The worker also
schedules one nightly run per file after 00:15 Cairo time once the settlement
date has passed.
Only mark a file complete when it covers the entire biller settlement day.
Missing records in partial files never resolve unknown payments. Check that
payment projections have caught up before running reconciliation. A rerun
can be requested after delayed payment events arrive.

## Events and delivery

Payment Processing now publishes versioned payment snapshots using
`EventBus.publishPayment` in the same database transaction as the payment-state
change. The projection records the biller code, payment reference, bill amount,
Cairo business date, customer contact details and a monotonically increasing
state-history version. Completed payments generate completion notifications. Payments that reach the final
`Refunded` state generate failure notifications, plus email when a destination is
supplied. `Unknown` and `Rejected` events are retained in the reconciliation
projection but do not trigger these customer notifications. A failed
delivery is retried three times after the initial attempt. Set
NOTIFICATION_SIMULATE_FAILURE=SMS on the worker to exercise the local
failure path. The included provider simulates delivery and sends no real
messages.

The worker compares settlement amounts exactly, reports duplicate lines,
unknown references, amount and status differences, and missing completed
payments. For Unknown payments it writes resolution candidates to the
`reconciliation.result` outbox. `ReconciliationResultConsumer` in
Payment Processing polls unacknowledged candidates, applies `RECEIVED` or
`NOT_RECEIVED` through `PaymentsService.applyBillerOutcome`, and acknowledges
a result only after the payment/wallet operation succeeds. Payment-row locking,
state guards and wallet operation keys protect against duplicate or concurrent
processing. An unacknowledged result is retried on a later poll. Retention
policy still needs a team decision.

## Observer pattern

The publisher records events and creates jobs for registered subscribers.
Notifications and Reconciliation independently react to payment updates.
Settlement arrival triggers reconciliation. This keeps the publisher free
of delivery and comparison details. See src/events/event-bus.service.ts
and the two handlers for the implementation.

The real biller status-query adapter remains a separate Member 2 dependency; `BILLER_STATUS_PORT` currently reports `UNAVAILABLE` until the team defines the biller-specific query contract.
