-- Additive only: do not replay historical migrations or reprice existing orders.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

create function public.enforce_one_time_welcome_coupon()
returns trigger language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare identity_email text;
begin
  identity_email:=lower(btrim(new.email));
  if identity_email is null or identity_email='' then
    raise exception 'WELCOME_COUPON_UNAVAILABLE';
  end if;
  -- All checkout request keys for this account share the same reservation lock.
  perform pg_advisory_xact_lock(hashtextextended('welcome-coupon:'||identity_email,0));
  if exists (
    select 1 from public.orders o
    left join public.inventory_holds h on h.order_id=o.id
    where lower(btrim(o.email))=identity_email and (
      o.status in ('paid','refunded') or (
        o.status='pending' and o.reward_state->>'applied'='true' and (
          h.state in ('reserved','committed','review') or
          (h.order_id is null and o.created_at>clock_timestamp()-interval '24 hours')
        )
      )
    )
  ) then raise exception 'WELCOME_COUPON_UNAVAILABLE'; end if;
  return new;
end $$;

revoke all on function public.enforce_one_time_welcome_coupon() from public,anon,authenticated;
grant execute on function public.enforce_one_time_welcome_coupon() to service_role;
create trigger orders_one_time_welcome_coupon before insert on public.orders
for each row when (
  new.pricing_version='2026-11-welcome-percent-v2' and new.reward_state->>'applied'='true'
) execute function public.enforce_one_time_welcome_coupon();
commit;
