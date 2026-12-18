# Fitment quota reliability and log volume

## Scope and invariants

- All request, distinct-model and daily ceilings remain unchanged. Shared PostgreSQL counters and transaction atomicity remain authoritative.
- Cloudflare visitor addresses are accepted only after the configured origin proof is verified. Unverified requests retain the platform-overwritten ingress address; arbitrary forwarded chains are not trusted.
- The quota function has a function-local 250 ms lock timeout. The accounting window is selected after both locks are acquired.
- Expired quota records are cleaned by a bounded, service-only job every five minutes. No order, payment, customer or analytics records are cleaned by this change.
- The existing inventory hold expiry remains every minute. Inventory health polling changes from every minute to every five minutes; its reports and alert rules remain unchanged.

## Transport and presentation

- Quota transport has a 4.5 second end-to-end budget, including body parsing. It retries once after a short jitter only for PostgreSQL `55P03`, which confirms transaction rollback. Network, response timeout and other ambiguous failures are not retried automatically.
- API failures remain JSON/503 with private, no-store headers. Page failures return a branded HTML/503 retry screen with Home and Cart navigation; protected catalogue data is not rendered when verification fails.
- One diagnostic is recorded per failed logical request, including a safe reason, elapsed time and attempt count. Secrets, raw addresses and database error messages are omitted.
- Automatic navigation prefetch is disabled in the main header/footer, home and campaign links to reduce speculative protected reads. Explicit clicks still navigate normally.

## Log accounting

The incident audit found API gateway records dominate observed log bytes. Existing connection/disconnection logging is already disabled. Necessary errors, slow query diagnostics, business audit records and customer behaviour events are retained. Reducing request frequency reduces future platform log ingestion; it does not subtract already-ingested bytes from the current billing cycle.

## Verification and recovery

The task evidence is retained under `outputs/quota-reliability-20261128/`: pre-change function/ACL/job snapshot, bounded-concurrency and lock rollback checks on a disposable loopback PostgreSQL instance, current full code gates, source attestation and live checks. Hosted-isolation waivers from B4/B7 are not claimed as tests performed.

The SQL rollback restores the previous quota function and monitor cadence and removes only the new quota cleanup job/function. The migration keeps the public quota RPC signature compatible with the prior deployment. Production promotion and rollback use the exact recorded deployment IDs; no payment or mail sending is part of verification.
