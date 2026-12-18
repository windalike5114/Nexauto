# New Zealand Stripe checkout update — 2026-11-06

User approved reusing the delivery address collected on the website, removing GST display and allocation, and retaining existing sale prices.

## Changes

- Current cart and checkout pricing record zero GST and zero included tax. Product prices, discounts, shipping and payable totals are unchanged.
- New pricing snapshots use `2026-11-non-gst-v3`; both previous pricing versions remain readable. No historical order or frozen checkout snapshot is rewritten. Legacy checkout retries retain the original Stripe request parameters, including the original Customer address mapping; this branch can be removed once legacy pending checkout attempts have been reconciled and retired.
- Customer-facing cart and checkout summaries no longer display inclusive GST. Confirmation emails no longer claim GST is included. Admin pricing retains historical positive GST amounts but hides zero GST.
- Stripe receives the collected recipient, phone and NZ address on the PaymentIntent as well as the Customer. Suburb is preserved alongside address line 2; region remains the state field. Checkout does not request a shipping address again. Billing address collection remains automatic when a payment method requires it.
- Stripe Checkout keeps English, NZD and disabled adaptive pricing; automatic tax is explicitly disabled. New Stripe invoices state “Not registered for GST.”
- The payment page provides support, shipping, returns, terms and privacy links, and the existing additional 1–3 business day rural delivery estimate.

## Verification and release boundary

Current focused checks: 65/65 pass. See `outputs/stripe-nz-targeted.log`.

Final verification passed: type checking, lint, 930/930 tests, architecture (745 files / zero violations), domain coverage (96.16% lines / 92.85% branches / 97.13% functions), application coverage (99.34% / 95.92% / 99.72%), and the production build. The final verify process exited 0. The earlier order-document failures occurred during another concurrent refactor; its latest changes passed the final project checks. None of that module was modified by this task.

Evidence: `outputs/stripe-nz-final-verify.log`, `outputs/stripe-nz-current-checks.log`, and `outputs/stripe-nz-targeted.log`. The last compatibility change was also rechecked with current full tests, type checking, lint and architecture (exit 0).

No deployment, Stripe account-wide configuration, real payment/refund, production database update, commit or push was performed. Dashboard payment activation and device-specific wallet rendering have not been verified. Existing B4/B7 release and real-payment gates remain applicable.
