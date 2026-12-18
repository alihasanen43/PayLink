# Architecture quality analysis

## Choice

PayLink uses a layered modular monolith for the API, with a separate worker
for Notifications and Reconciliation. PostgreSQL stores the event outbox,
subscriber jobs and module data. ADR-001 through ADR-003 describe the
architecture, communication and data ownership decisions.

## Performance

Payment requests can commit events with payment data and continue without
waiting for notification delivery or settlement comparison. The worker polls
for ready jobs and claims them using PostgreSQL row locks. Queue latency
depends on polling and backlog. Reconciliation loads the day's biller
snapshots and file records into memory, so large files need batch processing
and measurement before deployment at scale.

## Availability

The API and worker run in separate containers. A stopped worker leaves jobs
in PostgreSQL for later processing. Leases allow another worker to reclaim
interrupted jobs. Delivery is at least once, and the local notification
simulator does not establish external delivery guarantees. PostgreSQL remains
a shared dependency. Backups and recovery testing are deployment tasks.

## Modifiability

The event bus separates payment publication from notification and
reconciliation handlers. The observer subscriptions are defined in
src/events/event-bus.service.ts. Providers can be replaced behind the
notification delivery interface. Changes to event fields require coordination
with consumers. Payment Processing owns payment transitions and wallet
postings. Reconciliation publishes proposed outcomes for that module to apply.

## Verification and limitations

Unit tests cover settlement differences and notification retry behavior.
The Compose health checks cover the API, database and worker heartbeat.
Run the full Compose stack and verify a payment event and settlement file
after Member 3 connects the payment publisher and result consumer. Measure
queue lag and throughput on the team's test machine before claiming NFR
targets.
