-- Extend the existing reservation guard without modifying orders or function permissions.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
drop trigger orders_one_time_welcome_coupon on public.orders;
create trigger orders_one_time_welcome_coupon before insert on public.orders
for each row when (
  new.pricing_version in ('2026-11-welcome-percent-v2','2026-11-non-gst-v3')
  and new.reward_state->>'applied'='true'
) execute function public.enforce_one_time_welcome_coupon();
commit;
