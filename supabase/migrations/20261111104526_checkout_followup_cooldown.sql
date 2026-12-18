begin;
set local lock_timeout = '3s';

alter table public.checkout_followup_deliveries
  drop constraint checkout_followup_deliveries_email_key,
  drop constraint checkout_followup_deliveries_customer_profile_id_key;

create index checkout_followup_delivery_email on public.checkout_followup_deliveries (email);
create index checkout_followup_delivery_profile on public.checkout_followup_deliveries (customer_profile_id)
  where customer_profile_id is not null;

create function public.checkout_followup_delivery_blocked(target_order uuid, target_email text, target_profile uuid)
returns boolean
language sql stable security invoker set search_path = ''
as $$
  select exists (
    select 1 from public.checkout_followup_deliveries d
    left join public.orders original on original.id = d.order_id
    where d.order_id = target_order or (
      (d.email = target_email or d.customer_profile_id = target_profile or lower(trim(original.email)) = target_email)
      and (
        d.unsubscribed_at is not null
        or coalesce(d.sent_at, d.claimed_at) >= (
          (date_trunc('month', now() at time zone 'Pacific/Auckland') - interval '1 month')
          at time zone 'Pacific/Auckland'
        )
      )
    )
  );
$$;

revoke all on function public.checkout_followup_delivery_blocked(uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.checkout_followup_delivery_blocked(uuid,text,uuid) to service_role;

create or replace function public.checkout_followup_candidates(target_order uuid default null)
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
    and not public.checkout_followup_delivery_blocked(o.id, lower(trim(o.email)), o.customer_profile_id)
  order by o.created_at desc, o.id
  limit 10;
$$;

create or replace function public.claim_checkout_followup(target_order uuid)
returns table(email text, unsubscribe_token uuid)
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  target_email text;
  target_profile uuid;
begin
  select lower(trim(o.email)), o.customer_profile_id into target_email, target_profile
    from public.orders o where o.id = target_order;
  if target_email is null or target_email = '' then
    return;
  end if;

  -- The recipient and profile have separate lock namespaces and are acquired in that order.
  perform pg_advisory_xact_lock(1206708398, hashtext(target_email));
  if target_profile is not null then
    perform pg_advisory_xact_lock(1206708399, hashtext(target_profile::text));
  end if;

  return query
    insert into public.checkout_followup_deliveries as d (order_id, email, customer_profile_id)
    select c.order_id, c.email, c.profile_id from public.checkout_followup_candidates(target_order) c
    where c.email = target_email and c.profile_id is not distinct from target_profile
    on conflict (order_id) do nothing
    returning d.email, d.unsubscribe_token;
end;
$$;

commit;
