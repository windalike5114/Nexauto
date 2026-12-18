begin;
set local lock_timeout = '3s';
alter table public.orders add column saved_delivery_revision integer not null default 0 check (saved_delivery_revision>=0);
drop function public.saved_checkout_details(text,timestamptz);
create function public.saved_checkout_details(target_hash text, target_time timestamptz)
returns table(order_id uuid, session_id text, reminder_stage text, email text, shipping_address jsonb, delivery_revision integer)
language sql stable security invoker set search_path = ''
as $$
  select o.id, o.stripe_session_id, d.reminder_stage, o.email, o.shipping_address, o.saved_delivery_revision
  from public.checkout_followup_deliveries d join public.orders o on o.id=d.order_id
  where d.checkout_link_hash=target_hash and d.checkout_link_expires_at>target_time
    and d.reminder_stage in ('30m','1h') and lower(trim(o.email))=d.email
    and o.status='pending' and o.inventory_state='reserved' and o.stripe_payment_intent_id is null
    and left(o.stripe_session_id,8)='cs_live_'
    and not exists (
      select 1 from public.orders newer where newer.id<>o.id and newer.created_at>=o.created_at
        and (newer.status in ('paid','refunded') or newer.inventory_state='committed')
        and (newer.customer_profile_id=o.customer_profile_id or lower(trim(newer.email))=lower(trim(o.email)))
    );
$$;

create function public.save_saved_checkout_delivery(target_hash text, target_order uuid, expected_revision integer, target_address jsonb)
returns text language plpgsql volatile security invoker set search_path = '' set lock_timeout='3s'
as $$
declare revision integer;
begin
  if jsonb_typeof(target_address) is distinct from 'object' or target_address->>'country' is distinct from 'NZ'
    or coalesce(target_address->>'postcode','') !~ '^[0-9]{4}$'
    or length(coalesce(target_address->>'recipientName','')) not between 2 and 120
    or length(coalesce(target_address->>'phone','')) not between 7 and 40
    or length(coalesce(target_address->>'line1','')) not between 3 and 160
    or length(coalesce(target_address->>'city','')) not between 2 and 80 then
    raise exception 'SAVED_DELIVERY_INVALID';
  end if;
  select o.saved_delivery_revision into revision from public.orders o where o.id=target_order for update;
  if not found or not exists(select 1 from public.saved_checkout_details(target_hash,clock_timestamp()) c where c.order_id=target_order) then
    return 'unavailable';
  end if;
  if revision is distinct from expected_revision then return 'conflict'; end if;
  -- Shipping is fulfilled from the pre-collected website address; billing and payment parameters stay frozen.
  update public.orders set shipping_address=target_address,
    items_snapshot=jsonb_set(coalesce(items_snapshot,'{}'::jsonb),'{shipping_address}',target_address),
    saved_delivery_revision=saved_delivery_revision+1, updated_at=now() where id=target_order;
  update public.checkout_attempts set payment_json=(payment_json::jsonb || jsonb_build_object(
    'billingAddress',coalesce(payment_json::jsonb->'billingAddress',payment_json::jsonb->'shippingAddress'),
    'shippingAddress',target_address,
    'hasDifferentShippingAddress',coalesce(payment_json::jsonb->'billingAddress',payment_json::jsonb->'shippingAddress')<>target_address))::text
    where order_id=target_order;
  if not found then raise exception 'SAVED_CHECKOUT_UNAVAILABLE'; end if;
  return 'saved';
end;
$$;

revoke all on function public.saved_checkout_details(text,timestamptz),
  public.save_saved_checkout_delivery(text,uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.saved_checkout_details(text,timestamptz),
  public.save_saved_checkout_delivery(text,uuid,integer,jsonb) to service_role;
commit;
