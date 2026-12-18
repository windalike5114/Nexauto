# Cart-only welcome reward lookup

- Welcome reward eligibility is requested when the cart drawer is open or the current pathname is exactly `/cart`.
- Normal browsing, account changes while the cart is closed and unrelated cross-tab storage changes do not initiate reward lookups.
- Authentication changes synchronously invalidate cached eligibility, applied welcome rewards and checkout resume state. An identity generation check rejects responses that started before the change.
- Each active cart view permits one eligibility request at a time. Closing the view removes focus refresh and rejects late results. Reopening queries again; applied state for the same account is preserved only when the returned eligibility remains available.
- The site-wide welcome widget waits for known eligibility instead of displaying an account-specific entitlement before lookup. Coupon entry remains in the cart.
- Server-side coupon eligibility, prices, checkout authorization and payment creation remain authoritative. No database schema, tracking or payment rule changes are part of this optimization.

Evidence: `outputs/cart-reward-lazy-20261129/`. Verification includes both full code gate suites, exact release source attestation, browser checks for zero reward requests during ordinary browsing, drawer/cart activation, concurrent focus events and late responses after authentication changes. No real payment or email is sent.
