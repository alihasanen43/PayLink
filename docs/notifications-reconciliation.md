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

Payment Processing publishes versioned payment snapshots using
EventBus.publishPayment. Completed and failed payments generate SMS and
push notifications, plus email when a destination is supplied. A failed
delivery is retried three times after the initial attempt. Set
NOTIFICATION_SIMULATE_FAILURE=SMS on the worker to exercise the local
failure path. The included provider simulates delivery and sends no real
messages.

The worker compares settlement amounts exactly, reports duplicate lines,
unknown references, amount and status differences, and missing completed
payments. It writes resolution candidates for unknown payments to the
outbox. Payment Processing must consume those candidates idempotently and
perform financial changes through Wallet. The public result reader currently
returns unacknowledged candidates. Member 3 should call
EventBus.acknowledgeReconciliationResult with the same transaction manager
after applying a result. Concurrent consumers must serialize processing of
each payment. Retention still needs a team decision.

## Observer pattern

The publisher records events and creates jobs for registered subscribers.
Notifications and Reconciliation independently react to payment updates.
Settlement arrival triggers reconciliation. This keeps the publisher free
of delivery and comparison details. See src/events/event-bus.service.ts
and the two handlers for the implementation.
