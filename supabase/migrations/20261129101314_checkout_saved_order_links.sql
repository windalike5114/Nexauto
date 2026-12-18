begin;
set local lock_timeout = '3s';
alter table public.checkout_followup_deliveries
  add column checkout_link_hash text unique check (checkout_link_hash ~ '^[a-f0-9]{64}$'),
  add column checkout_link_expires_at timestamptz,
  add constraint checkout_followup_link_complete
    check ((checkout_link_hash is null) = (checkout_link_expires_at is null));

create function public.saved_checkout_details(target_hash text, target_time timestamptz)
returns table(order_id uuid, session_id text, reminder_stage text, email text, shipping_address jsonb)
language sql stable security invoker set search_path = ''
as $$
  select o.id, o.stripe_session_id, d.reminder_stage, o.email, o.shipping_address
  from public.checkout_followup_deliveries d
  join public.orders o on o.id=d.order_id
  where d.checkout_link_hash=target_hash and d.checkout_link_expires_at>target_time
    and d.reminder_stage in ('30m','1h') and lower(trim(o.email))=d.email
    and o.status='pending' and o.inventory_state='reserved' and o.stripe_payment_intent_id is null
    and left(o.stripe_session_id,8)='cs_live_'
    and not exists (
      select 1 from public.orders newer
      where newer.id<>o.id and newer.created_at>=o.created_at
        and (newer.status in ('paid','refunded') or newer.inventory_state='committed')
        and (newer.customer_profile_id=o.customer_profile_id or lower(trim(newer.email))=lower(trim(o.email)))
    );
$$;
revoke all on function public.saved_checkout_details(text,timestamptz) from public, anon, authenticated;
grant execute on function public.saved_checkout_details(text,timestamptz) to service_role;
commit;
