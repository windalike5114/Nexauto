begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

-- Keep existing claims and their recovery and unsubscribe links valid.
alter table public.checkout_draft_followup_deliveries
  drop constraint checkout_draft_followup_deliveries_reminder_stage_check,
  add constraint checkout_draft_followup_deliveries_reminder_stage_check
    check (reminder_stage in ('30m','1h','24h'));

create or replace function public.checkout_draft_followup_active(target_draft uuid,target_revision integer) returns boolean
language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.checkout_progress p where p.id=target_draft and p.revision=target_revision
    and p.order_id is null and p.expires_at>now() and (
      (p.updated_at<=now()-interval '30 minutes' and p.updated_at>now()-interval '1 hour')
      or (p.updated_at<=now()-interval '24 hours' and p.updated_at>now()-interval '25 hours')
    )
    and not exists(select 1 from public.orders o where lower(trim(o.email))=lower(trim(p.email)) and o.created_at>=p.created_at)
    and not exists(select 1 from public.checkout_followup_deliveries d where d.email=lower(trim(p.email)) and d.unsubscribed_at is not null)
    and not exists(select 1 from public.checkout_draft_followup_deliveries d where d.email=lower(trim(p.email)) and d.unsubscribed_at is not null));
$$;

create or replace function public.checkout_draft_followup_blocked(target_draft uuid,target_email text,target_stage text) returns boolean
language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.checkout_draft_followup_deliveries d where
    (d.draft_id=target_draft and (d.reminder_stage=target_stage or
      (target_stage='24h' and (d.reminder_stage='1h' or
        (d.reminder_stage='30m' and coalesce(d.sent_at,d.claimed_at)>now()-interval '25 minutes')))))
    or (d.email=target_email and (d.unsubscribed_at is not null or (d.draft_id<>target_draft and coalesce(d.sent_at,d.claimed_at)>=
      ((date_trunc('month',now() at time zone 'Pacific/Auckland')-interval '1 month') at time zone 'Pacific/Auckland')))))
  or exists(select 1 from public.checkout_followup_deliveries d where d.email=target_email and
    (d.unsubscribed_at is not null or coalesce(d.sent_at,d.claimed_at)>=
      ((date_trunc('month',now() at time zone 'Pacific/Auckland')-interval '1 month') at time zone 'Pacific/Auckland')));
$$;

create or replace function public.checkout_draft_followup_candidates(target_draft uuid default null) returns table(draft_id uuid,reminder_stage text,progress jsonb)
language sql stable security invoker set search_path='' as $$
  select p.id,due.stage,to_jsonb(p)-'subject_hash' from public.checkout_progress p
  cross join lateral(select case when p.updated_at>now()-interval '1 hour' then '30m' else '24h' end stage) due
  where (target_draft is null or p.id=target_draft) and public.checkout_draft_followup_active(p.id,p.revision)
    and lower(trim(p.email)) not like '%@nexautoparts.co.nz' and lower(trim(p.email)) not like '%.invalid'
    and jsonb_array_length(p.items)>0 and not exists(select 1 from jsonb_array_elements(p.items) x
      where jsonb_typeof(x->'reference') is distinct from 'object' or x#>>'{reference,productId}'='test_product')
    and not public.checkout_draft_followup_blocked(p.id,lower(trim(p.email)),due.stage)
  order by p.updated_at,p.id limit 10;
$$;

create or replace function public.checkout_followup_delivery_blocked(target_order uuid,target_email text,target_profile uuid,target_stage text)
returns boolean language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.checkout_followup_deliveries d left join public.orders original on original.id=d.order_id
    where (d.order_id=target_order and d.reminder_stage in ('legacy',target_stage)) or
      ((d.email=target_email or d.customer_profile_id=target_profile or lower(trim(original.email))=target_email) and
        (d.unsubscribed_at is not null or (d.order_id<>target_order and coalesce(d.sent_at,d.claimed_at)>=
          ((date_trunc('month',now() at time zone 'Pacific/Auckland')-interval '1 month') at time zone 'Pacific/Auckland')) or
        (d.order_id=target_order and d.reminder_stage='30m' and target_stage='1h' and coalesce(d.sent_at,d.claimed_at)>now()-interval '25 minutes'))))
  or exists(select 1 from public.checkout_draft_followup_deliveries d where d.email=target_email and
    (d.unsubscribed_at is not null or (coalesce(d.sent_at,d.claimed_at)>=
      ((date_trunc('month',now() at time zone 'Pacific/Auckland')-interval '1 month') at time zone 'Pacific/Auckland') and
      (not exists(select 1 from public.checkout_progress p where p.id=d.draft_id and p.order_id=target_order)
        or target_stage='30m' or d.reminder_stage in ('1h','24h') or coalesce(d.sent_at,d.claimed_at)>now()-interval '25 minutes'))));
$$;

commit;
