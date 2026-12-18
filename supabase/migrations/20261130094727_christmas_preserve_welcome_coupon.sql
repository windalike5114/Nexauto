begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

-- Preserve unused rewards without changing historical orders or Black Friday policy.
create function public.campaign_preserves_welcome_coupon(created_at timestamptz, pricing jsonb, reward jsonb)
returns boolean language sql immutable security invoker set search_path='' as $$
  select public.black_friday_preserves_welcome_coupon(created_at,pricing,reward)
    or coalesce(
      created_at >= '2026-11-30T11:00:00Z'::timestamptz
      and created_at < '2026-12-24T11:00:00Z'::timestamptz
      and pricing->>'campaignId'='christmas-2026'
      and coalesce(reward->>'applied','false') <> 'true', false);
$$;
revoke all on function public.campaign_preserves_welcome_coupon(timestamptz,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.campaign_preserves_welcome_coupon(timestamptz,jsonb,jsonb) to service_role;

create or replace function public.has_welcome_coupon_disqualifying_order(p_email text)
returns boolean language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.orders o
    where lower(btrim(o.email))=lower(btrim(p_email)) and o.status in ('paid','refunded')
    and not public.campaign_preserves_welcome_coupon(o.created_at,o.pricing_snapshot,o.reward_state));
$$;
revoke all on function public.has_welcome_coupon_disqualifying_order(text) from public,anon,authenticated;
grant execute on function public.has_welcome_coupon_disqualifying_order(text) to service_role;

create or replace function public.enforce_one_time_welcome_coupon()
returns trigger language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare identity_email text;
begin
  identity_email:=lower(btrim(new.email));
  if identity_email is null or identity_email='' then
    raise exception 'WELCOME_COUPON_UNAVAILABLE';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('welcome-coupon:'||identity_email,0));
  if exists (
    select 1 from public.orders o left join public.inventory_holds h on h.order_id=o.id
    where lower(btrim(o.email))=identity_email and (
      (o.status in ('paid','refunded') and not public.campaign_preserves_welcome_coupon(o.created_at,o.pricing_snapshot,o.reward_state))
      or (o.status='pending' and o.reward_state->>'applied'='true' and (
        h.state in ('reserved','committed','review') or
        (h.order_id is null and o.created_at>clock_timestamp()-interval '24 hours')
      ))
    )
  ) then raise exception 'WELCOME_COUPON_UNAVAILABLE'; end if;
  return new;
end $$;
commit;
