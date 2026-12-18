begin;
set local lock_timeout = '3s';

-- Keep historical deliveries and unsubscribe links; legacy sends are never replayed.
alter table public.checkout_followup_deliveries
  add column reminder_stage text not null default 'legacy'
    check (reminder_stage in ('legacy', '30m', '1h')),
  drop constraint checkout_followup_deliveries_pkey,
  add primary key (order_id, reminder_stage);

drop function public.claim_checkout_followup(uuid);
drop function public.checkout_followup_candidates(uuid);
drop function public.checkout_followup_delivery_blocked(uuid, text, uuid);

create function public.checkout_followup_delivery_blocked(
  target_order uuid, target_email text, target_profile uuid, target_stage text
)
returns boolean
language sql stable security invoker set search_path = ''
as $$
  select exists (
    select 1 from public.checkout_followup_deliveries d
    left join public.orders original on original.id = d.order_id
    where (d.order_id = target_order and d.reminder_stage in ('legacy', target_stage))
      or (
        (d.email = target_email or d.customer_profile_id = target_profile or lower(trim(original.email)) = target_email)
        and (
          d.unsubscribed_at is not null
          or (d.order_id <> target_order and coalesce(d.sent_at, d.claimed_at) >= (
            (date_trunc('month', now() at time zone 'Pacific/Auckland') - interval '1 month')
            at time zone 'Pacific/Auckland'
          ))
          -- A delayed first reminder must not be followed immediately by the second.
          or (d.order_id = target_order and d.reminder_stage = '30m' and target_stage = '1h'
            and coalesce(d.sent_at, d.claimed_at) > now() - interval '25 minutes')
        )
      )
  );
$$;

create function public.checkout_followup_candidates(target_order uuid default null)
returns table(order_id uuid, session_id text, email text, profile_id uuid, reminder_stage text)
language sql stable security invoker set search_path = ''
as $$
  select o.id, o.stripe_session_id, lower(trim(o.email)), o.customer_profile_id, due.stage
  from public.orders o
  cross join lateral (select case when o.created_at > now() - interval '1 hour' then '30m' else '1h' end stage) due
  where (target_order is null or o.id = target_order)
    and o.created_at <= now() - interval '30 minutes'
    and o.created_at > now() - interval '90 minutes'
    and o.status = 'pending'
    and (o.inventory_state = 'reserved'
      or (o.inventory_state = 'released' and o.items_snapshot->>'checkout_state' = 'checkout_expired'))
    and o.email is not null and trim(o.email) <> ''
    and lower(trim(o.email)) not like '%@nexautoparts.co.nz'
    and left(o.stripe_session_id, 8) = 'cs_live_'
    and o.stripe_payment_intent_id is null
    and not exists (
      select 1 from jsonb_array_elements(o.items_snapshot->'items') item
      where item->>'product_id' = 'test_product'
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
    and not public.checkout_followup_delivery_blocked(o.id, lower(trim(o.email)), o.customer_profile_id, due.stage)
  order by o.created_at, o.id
  limit 10;
$$;

create function public.claim_checkout_followup(target_order uuid, target_stage text)
returns table(email text, unsubscribe_token uuid)
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  target_email text;
  target_profile uuid;
begin
  -- Serialize against payment finalisation as well as other reminder workers.
  select lower(trim(o.email)), o.customer_profile_id into target_email, target_profile
    from public.orders o where o.id = target_order for update;
  if target_email is null or target_email = '' or target_stage not in ('30m', '1h') then
    return;
  end if;
  perform pg_advisory_xact_lock(1206708398, hashtext(target_email));
  if target_profile is not null then
    perform pg_advisory_xact_lock(1206708399, hashtext(target_profile::text));
  end if;

  return query
    insert into public.checkout_followup_deliveries as d (order_id, email, customer_profile_id, reminder_stage)
    select c.order_id, c.email, c.profile_id, c.reminder_stage from public.checkout_followup_candidates(target_order) c
    where c.reminder_stage = target_stage and c.email = target_email and c.profile_id is not distinct from target_profile
    on conflict (order_id, reminder_stage) do nothing
    returning d.email, d.unsubscribe_token;
end;
$$;

revoke all on function public.checkout_followup_candidates(uuid), public.claim_checkout_followup(uuid, text),
  public.checkout_followup_delivery_blocked(uuid, text, uuid, text) from public, anon, authenticated;
grant execute on function public.checkout_followup_candidates(uuid), public.claim_checkout_followup(uuid, text),
  public.checkout_followup_delivery_blocked(uuid, text, uuid, text) to service_role;

drop index public.checkout_followup_expired;
create index checkout_followup_pending on public.orders (created_at)
  where status = 'pending' and inventory_state in ('reserved', 'released');
commit;
