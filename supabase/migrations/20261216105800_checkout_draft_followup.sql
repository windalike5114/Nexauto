begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

alter table public.checkout_progress add column id uuid not null default gen_random_uuid() unique;
create index checkout_progress_reminder_due on public.checkout_progress(updated_at) where order_id is null;
create table public.checkout_draft_followup_deliveries (
  draft_id uuid not null, reminder_stage text not null check(reminder_stage in ('30m','1h')),
  revision integer not null check(revision>0), email text not null,
  claimed_at timestamptz not null default now(), sent_at timestamptz,
  unsubscribe_token uuid not null unique default gen_random_uuid(), unsubscribed_at timestamptz,
  return_token_hash text unique check(return_token_hash ~ '^[a-f0-9]{64}$'), return_expires_at timestamptz,
  primary key(draft_id,reminder_stage), check((return_token_hash is null)=(return_expires_at is null))
);
alter table public.checkout_draft_followup_deliveries enable row level security;
revoke all on public.checkout_draft_followup_deliveries from public,anon,authenticated;
grant select,insert,update on public.checkout_draft_followup_deliveries to service_role;
create index checkout_draft_followup_email on public.checkout_draft_followup_deliveries(email);

create function public.checkout_draft_followup_active(target_draft uuid,target_revision integer) returns boolean
language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.checkout_progress p where p.id=target_draft and p.revision=target_revision
    and p.order_id is null and p.expires_at>now() and p.updated_at<=now()-interval '30 minutes'
    and p.updated_at>now()-interval '90 minutes'
    and not exists(select 1 from public.orders o where lower(trim(o.email))=lower(trim(p.email)) and o.created_at>=p.created_at)
    and not exists(select 1 from public.checkout_followup_deliveries d where d.email=lower(trim(p.email)) and d.unsubscribed_at is not null)
    and not exists(select 1 from public.checkout_draft_followup_deliveries d where d.email=lower(trim(p.email)) and d.unsubscribed_at is not null));
$$;

create function public.checkout_draft_followup_blocked(target_draft uuid,target_email text,target_stage text) returns boolean
language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.checkout_draft_followup_deliveries d where
    (d.draft_id=target_draft and (d.reminder_stage=target_stage or
      (target_stage='1h' and d.reminder_stage='30m' and coalesce(d.sent_at,d.claimed_at)>now()-interval '25 minutes')))
    or (d.email=target_email and (d.unsubscribed_at is not null or (d.draft_id<>target_draft and coalesce(d.sent_at,d.claimed_at)>=
      ((date_trunc('month',now() at time zone 'Pacific/Auckland')-interval '1 month') at time zone 'Pacific/Auckland')))))
  or exists(select 1 from public.checkout_followup_deliveries d where d.email=target_email and
    (d.unsubscribed_at is not null or coalesce(d.sent_at,d.claimed_at)>=
      ((date_trunc('month',now() at time zone 'Pacific/Auckland')-interval '1 month') at time zone 'Pacific/Auckland')));
$$;

create function public.checkout_draft_followup_candidates(target_draft uuid default null) returns table(draft_id uuid,reminder_stage text,progress jsonb)
language sql stable security invoker set search_path='' as $$
  select p.id,due.stage,to_jsonb(p)-'subject_hash' from public.checkout_progress p
  cross join lateral(select case when p.updated_at>now()-interval '1 hour' then '30m' else '1h' end stage) due
  where (target_draft is null or p.id=target_draft) and public.checkout_draft_followup_active(p.id,p.revision)
    and lower(trim(p.email)) not like '%@nexautoparts.co.nz' and lower(trim(p.email)) not like '%.invalid'
    and jsonb_array_length(p.items)>0 and not exists(select 1 from jsonb_array_elements(p.items) x
      where jsonb_typeof(x->'reference') is distinct from 'object' or x#>>'{reference,productId}'='test_product')
    and not public.checkout_draft_followup_blocked(p.id,lower(trim(p.email)),due.stage)
  order by p.updated_at,p.id limit 10;
$$;

create function public.claim_checkout_draft_followup(target_draft uuid,target_revision integer,target_stage text)
returns table(email text,unsubscribe_token uuid) language plpgsql security invoker set search_path='' as $$
declare p public.checkout_progress;
begin
  select * into p from public.checkout_progress where id=target_draft for update;
  if not found or p.revision<>target_revision then return; end if;
  perform pg_advisory_xact_lock(1206708398,hashtext(lower(trim(p.email))));
  return query insert into public.checkout_draft_followup_deliveries as d(draft_id,reminder_stage,revision,email)
    select c.draft_id,c.reminder_stage,p.revision,lower(trim(p.email)) from public.checkout_draft_followup_candidates(target_draft) c
    where c.reminder_stage=target_stage on conflict(draft_id,reminder_stage) do nothing returning d.email,d.unsubscribe_token;
end;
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
        or target_stage='30m' or d.reminder_stage='1h' or coalesce(d.sent_at,d.claimed_at)>now()-interval '25 minutes'))));
$$;

create function public.checkout_draft_return_details(target_hash text) returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('draft_id',p.id,'progress',to_jsonb(p)-'subject_hash')
  from public.checkout_draft_followup_deliveries d join public.checkout_progress p on p.id=d.draft_id
  where d.return_token_hash=target_hash and d.return_expires_at>now() and p.expires_at>now() and p.order_id is null
    and lower(trim(p.email))=d.email
    and not exists(select 1 from public.orders o where lower(trim(o.email))=d.email and o.created_at>=p.created_at);
$$;

create function public.resume_checkout_draft(target_hash text,target_subject text,target_revision integer) returns boolean
language plpgsql security invoker set search_path='' as $$
declare p public.checkout_progress; draft uuid;
begin
  if target_subject is null or target_subject !~ '^[a-f0-9]{64}$' then return false; end if;
  perform pg_advisory_xact_lock(1206708401,0);
  -- Match normal progress saves and serialise two return links targeting the same browser.
  perform pg_advisory_xact_lock(hashtextextended(target_subject,0));
  select (public.checkout_draft_return_details(target_hash)->>'draft_id')::uuid into draft;
  if draft is null then return false; end if;
  select * into p from public.checkout_progress where id=draft for update;
  if not found or p.revision<>target_revision or public.checkout_draft_return_details(target_hash) is null then return false; end if;
  delete from public.checkout_progress where subject_hash=target_subject and id<>p.id;
  update public.checkout_progress set subject_hash=target_subject,revision=revision+1,updated_at=now() where id=p.id;
  return true;
end;
$$;

create or replace function public.save_checkout_progress(p_subject text,p_revision integer,p_email text,p_items jsonb,p_delivery jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare saved public.checkout_progress;
begin
  if p_revision<0 or p_subject is null or p_subject !~ '^[a-f0-9]{64}$' then raise exception 'Invalid checkout progress'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_subject,0));
  select * into saved from public.checkout_progress where subject_hash=p_subject for update;
  if found then
    if saved.order_id is not null or saved.expires_at<=now() then
      if p_revision<>0 then return null; end if;
      update public.checkout_progress set id=gen_random_uuid(),email=p_email,items=p_items,delivery=p_delivery,revision=revision+1,
        created_at=now(),updated_at=now(),expires_at=now()+interval '7 days',order_id=null where subject_hash=p_subject returning * into saved;
    else
      if saved.revision<>p_revision then return null; end if;
      update public.checkout_progress set id=case when lower(trim(email))<>lower(trim(p_email)) then gen_random_uuid() else id end,
        created_at=case when lower(trim(email))<>lower(trim(p_email)) then now() else created_at end,
        email=p_email,items=p_items,delivery=p_delivery,revision=revision+1,updated_at=now() where subject_hash=p_subject returning * into saved;
    end if;
  else
    if p_revision<>0 then return null; end if;
    insert into public.checkout_progress(subject_hash,email,items,delivery) values(p_subject,p_email,p_items,p_delivery) returning * into saved;
  end if;
  return to_jsonb(saved)-'subject_hash';
end;
$$;

revoke all on function public.checkout_draft_followup_active(uuid,integer),public.checkout_draft_followup_blocked(uuid,text,text),
 public.checkout_draft_followup_candidates(uuid),public.claim_checkout_draft_followup(uuid,integer,text),public.checkout_draft_return_details(text),
 public.resume_checkout_draft(text,text,integer) from public,anon,authenticated;
grant execute on function public.checkout_draft_followup_active(uuid,integer),public.checkout_draft_followup_blocked(uuid,text,text),
 public.checkout_draft_followup_candidates(uuid),public.claim_checkout_draft_followup(uuid,integer,text),public.checkout_draft_return_details(text),
 public.resume_checkout_draft(text,text,integer) to service_role;
commit;
