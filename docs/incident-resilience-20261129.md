# November 29 availability incident

## Observed evidence

The 05:10–05:35 UTC window contains quota HTTP deadline failures, 25-second middleware failures (including `/api/site-analytics`), database lock/statement timeouts and slow unrelated reads. Logs show 316 order-claim calls and 1,224 middleware user checks. Multiple browser tabs were confirmed by the user. The records establish contention and latency; they do not independently establish CPU exhaustion or a Supabase platform outage.

## Changes

- Keep shared, fail-closed quota checks on catalogue pages and saved-selection home/specials pages. Do not apply them to unrelated public pages or campaign font assets.
- Analytics, marketing collection and public campaign/static assets do not run redundant middleware user refresh. Protected routes still authenticate. Other middleware refreshes have a three-second total deadline, abort outstanding transport and reject late cookie updates.
- Cart welcome rewards use a dedicated identity/eligibility read. This path does not create profiles, claim orders or fetch order history. Account pages retain their existing ownership and claim flow. Cross-tab cart updates refresh rewards only for explicit authentication changes.
- Analytics rate limiting uses the verified visitor identity already used for fitment quotas. Limits and origin proof requirements are unchanged.
- Browser/checkout event writes use atomic `ON CONFLICT DO NOTHING` semantics so repeated IDs preserve their original records without duplicate-key errors. Retention, privacy signals and event failure status remain unchanged; failures are not disguised as accepted writes.

## Verification scope

Current code gates, synthetic session fault tests, source attestation, read-only production browsing and a reversible diagnostic behaviour event round trip are retained in `outputs/incident-reliability-20261129`. No real payment or email sending is authorized. Previous hosted-isolation waivers are not represented as performed tests. No infrastructure plan upgrade or database schema change is part of this release.
