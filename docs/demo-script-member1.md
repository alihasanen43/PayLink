# Member 1 Demo Script (2 minutes)

## Before the demo

Use a demo customer wallet with a valid EGP `TOP_UP_FUNDING` clearing account.
The quote step also needs a biller-service fixture and one active fee rule.
Fresh migrations do not seed Member 2's biller/service catalog or production
fee rules, so provision approved demo data first. Use a fixed 2.50 EGP rule for
the example below and verify it is active before recording.

The wallet transaction-history endpoint lists transactions; use the read-only
SQL query in the final step to show the underlying ledger postings. Payment
hold/release are Member 1 service hooks invoked by payment orchestration, not
public wallet HTTP routes.

## Walkthrough

### 0:00-0:25 — Top up

**Say:** “I am adding 500.00 EGP to this customer's wallet. The request is
idempotent, and the balance is derived from ledger entries.”

Call `POST /wallets/{walletId}/top-up` with:

```http
Idempotency-Key: demo-topup-2026
Content-Type: application/json
```

```json
{
  "amount": "500.00",
  "method": "CARD_SIMULATED"
}
```

Show `GET /wallets/{walletId}/balance`: available 500.00, held 0.00. The
top-up ledger posting credits wallet `AVAILABLE` and debits the
`TOP_UP_FUNDING` clearing account.

### 0:25-0:45 — Quote the fee

**Say:** “Before payment, the customer sees the bill amount, fee, and total.”

Call `GET /fees/quote?billerServiceId={configuredServiceId}&amount=97.50`.
With the verified 2.50 EGP fixed-fee fixture, show a 97.50 amount, 2.50 fee,
and 100.00 total. Do not use this sample result if the active demo rule differs.

### 0:45-1:10 — Hold the total

**Say:** “The payment owner creates the payment and calls the Member 1 hold
hook before sending it to the biller.”

Have the Member 3 orchestration/test harness call
`WalletService.hold(paymentId, "100.00", "demo-hold-2026")`. Show the balance
change to available 400.00 and held 100.00. The ledger debits `AVAILABLE` and
credits `HELD`.

### 1:10-1:35 — Definitive failure and release

**Say:** “The biller definitively rejects this payment. This is a failed
payment, so orchestration releases the hold; it does not issue a
completed-payment refund.”

After the payment is marked `FAILED`, have orchestration call
`WalletService.release(holdId, "demo-release-2026")`. Show available 500.00
and held 0.00. The release debits `HELD` and credits `AVAILABLE`. Do not call
`confirmCharge`; that hook is only for a `COMPLETED` payment.

### 1:35-2:00 — Inspect ledger evidence

Run this read-only query using the three operation keys shown above:

```sql
SELECT wt.operation_type,
       wt.operation_key,
       le.wallet_id,
       le.clearing_account_id,
       le.balance_bucket,
       le.direction,
       le.amount,
       le.description
FROM wallet_transaction AS wt
JOIN ledger_entry AS le USING (wallet_transaction_id)
WHERE wt.operation_key IN (
  'demo-topup-2026',
  'demo-hold-2026',
  'demo-release-2026'
)
ORDER BY wt.created_at, le.ledger_entry_id;
```

**Close:** “The top-up, hold, and release each have ledger evidence. The hold
and release net to zero for both wallet balance buckets, returning the wallet
to its original 500.00 EGP.”

