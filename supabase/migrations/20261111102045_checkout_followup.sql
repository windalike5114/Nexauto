begin;
set local lock_timeout = '3s';

create table public.checkout_followup_codes (
  month date primary key,
  code text not null unique check (code ~ '^[A-Z0-9]{5}$' and code ~ '[A-Z]' and code ~ '[0-9]')
);

create table public.checkout_followup_deliveries (
  order_id uuid primary key,
  customer_profile_id uuid unique,
  email text not null unique,
  unsubscribe_token uuid not null unique default gen_random_uuid(),
  claimed_at timestamptz not null default now(),
  sent_at timestamptz,
  unsubscribed_at timestamptz
);

alter table public.checkout_followup_codes enable row level security;
alter table public.checkout_followup_deliveries enable row level security;
revoke all on public.checkout_followup_codes, public.checkout_followup_deliveries
  from public, anon, authenticated, service_role;
grant select, insert on public.checkout_followup_codes to service_role;
grant select, insert, update on public.checkout_followup_deliveries to service_role;

create index checkout_followup_expired on public.orders (created_at)
  where status = 'pending' and inventory_state = 'released' and items_snapshot->>'checkout_state' = 'checkout_expired';
create index checkout_followup_order_email on public.orders (lower(trim(email)), created_at)
  where email is not null;
create index checkout_followup_order_profile on public.orders (customer_profile_id, created_at)
  where customer_profile_id is not null;

create function public.checkout_followup_candidates(target_order uuid default null)
returns table(order_id uuid, session_id text, email text, profile_id uuid)
language sql stable security invoker set search_path = ''
as $$
  select o.id, o.stripe_session_id, lower(trim(o.email)), o.customer_profile_id
  from public.orders o
  where (target_order is null or o.id = target_order)
    and o.created_at >= now() - interval '8 days'
    and o.status = 'pending' and o.inventory_state = 'released'
    and o.items_snapshot->>'checkout_state' = 'checkout_expired'
    and o.email is not null and trim(o.email) <> ''
    and lower(trim(o.email)) not like '%@nexautoparts.co.nz'
    and left(o.stripe_session_id, 8) = 'cs_live_'
    and o.stripe_payment_intent_id is null
    and not exists (
      select 1 from jsonb_array_elements(o.items_snapshot->'items') item
      where item->>'product_id' = 'test_product'
    )
    and exists (
      select 1 from public.stripe_webhook_events event
      where event.stripe_session_id = o.stripe_session_id
        and event.related_order_id = o.id
        and event.event_type = 'checkout.session.expired'
        and event.status in ('processed', 'processed_deferred')
        and event.processed_at between now() - interval '7 days' and now() - interval '2 hours'
    )
    and not exists (
      select 1 from public.stripe_webhook_events event
      where (event.stripe_session_id = o.stripe_session_id or event.related_order_id = o.id)
        and event.event_type in ('checkout.session.completed', 'checkout.session.async_payment_failed',
          'checkout.session.async_payment_succeeded', 'payment_intent.payment_failed')
    )
    and not exists (
      select 1 from public.orders newer
      where newer.id <> o.id and newer.created_at >= o.created_at
        and (newer.status in ('paid', 'refunded') or newer.inventory_state = 'committed')
        and (newer.customer_profile_id = o.customer_profile_id or lower(trim(newer.email)) = lower(trim(o.email)))
    )
    and not exists (
      select 1 from public.checkout_followup_deliveries d
      where d.customer_profile_id = o.customer_profile_id or d.email = lower(trim(o.email))
    )
  order by o.created_at desc, o.id
  limit 10;
$$;

create function public.claim_checkout_followup(target_order uuid)
returns table(email text, unsubscribe_token uuid)
language sql volatile security invoker set search_path = ''
as $$
  insert into public.checkout_followup_deliveries as d (order_id, email, customer_profile_id)
    select c.order_id, c.email, c.profile_id from public.checkout_followup_candidates(target_order) c
    on conflict do nothing
    returning d.email, d.unsubscribe_token;
$$;

create function public.current_checkout_followup_code(proposed_code text)
returns table(code text, month text, expires_at timestamptz)
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  local_month date := date_trunc('month', now() at time zone 'Pacific/Auckland')::date;
begin
  insert into public.checkout_followup_codes (month, code)
    values (local_month, proposed_code) on conflict do nothing;
  return query select c.code, to_char(c.month, 'YYYY-MM'),
    (c.month + interval '1 month') at time zone 'Pacific/Auckland'
    from public.checkout_followup_codes c where c.month = local_month;
end;
$$;

revoke all on function public.checkout_followup_candidates(uuid), public.claim_checkout_followup(uuid),
  public.current_checkout_followup_code(text) from public, anon, authenticated;
grant execute on function public.checkout_followup_candidates(uuid), public.claim_checkout_followup(uuid),
  public.current_checkout_followup_code(text) to service_role;
commit;
