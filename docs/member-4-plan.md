# Member 4 delivery plan

## Completed in this checkout

1. Notifications handles completed and failed payments with SMS, push and
   optional email. It records attempts and marks exhausted deliveries undelivered.
2. Reconciliation stores settlement files, compares daily payment projections
   and records discrepancies. Unknown-payment outcomes are published for
   Payment Processing to review and apply.
3. The PostgreSQL event bus and separate worker support the Observer pattern.
   The communication ADR and architecture quality analysis describe the choice.
4. Compose includes worker health checks. The rollback script can redeploy a
   previously built application image.

## Team integration

1. Integrated in the consolidated application: Member 3 imports EventsModule
   and calls EventBus.publishPayment with the payment transaction manager. The
   event snapshot carries the payment reference, biller code, settlement date,
   state-history version and customer contact fields. Reconciliation results
   are consumed idempotently through PaymentProcessing and Wallet. End-to-end
   Compose verification remains outstanding.
2. Run the full Compose stack with the biller overlay. Submit a settlement
   file after payment projections have caught up. Verify notification results,
   discrepancy reports and an unknown-payment resolution end to end.
3. Exercise the unavailable SMS provider and settlement mismatch hard cases.
   Run the domain coverage gate and record the actual results.
4. Retain the previous application image tag before a deployment. Test
   scripts/rollback-app.ps1 against a schema-compatible image. The script
   changes application containers only. Database migrations and data are
   not rolled back.
5. Compile the final report with the other members' sections, actual test
   results and the architecture analysis. Collect everyone's demo footage,
   README contributions and genuine prompt-log entries.

## Local deployment

~~~powershell
docker compose -f docker-compose.yml -f docker-compose.billers.yml up -d --build --wait
docker compose -f docker-compose.yml -f docker-compose.billers.yml ps
Invoke-RestMethod http://localhost:3000/health
~~~

For a previously tagged, schema-compatible local image

~~~powershell
./scripts/rollback-app.ps1 -PreviousTag previous -IncludeBillers
~~~

Keep a known-good image tag before replacing the current image. Confirm
database compatibility and take a backup before any migration that changes
existing data. Rollback has not been exercised in this checkout.
