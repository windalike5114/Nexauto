begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
create table public.inventory_monitor_state (
  singleton boolean primary key default true check(singleton),
  signature text not null default 'healthy',
  last_checked_at timestamptz not null default now()
);
insert into public.inventory_monitor_state(singleton) values(true);
create table public.inventory_monitor_notifications (
  run_key uuid primary key default gen_random_uuid(),
  report jsonb not null check(jsonb_typeof(report)='object'),
  token uuid not null default gen_random_uuid(),
  lease_until timestamptz not null default '-infinity',
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  provider_id text
);
create index inventory_monitor_pending on public.inventory_monitor_notifications(created_at) where sent_at is null;
alter table public.inventory_monitor_state enable row level security;
alter table public.inventory_monitor_notifications enable row level security;
revoke all on public.inventory_monitor_state,public.inventory_monitor_notifications from public,anon,authenticated;
grant select,insert,update on public.inventory_monitor_state to service_role;
grant select,insert,update,delete on public.inventory_monitor_notifications to service_role;

create function public.claim_inventory_monitor_report(p_report jsonb) returns jsonb
language plpgsql security invoker set search_path='' set lock_timeout='3s' set statement_timeout='5s' as $$
declare kind text; next_signature text; previous text; stored jsonb; selected public.inventory_monitor_notifications;
begin
  kind:=p_report->>'kind';
  if p_report is null or jsonb_typeof(p_report)<>'object' or octet_length(p_report::text)>2048
     or kind is null or kind not in ('healthy','alert','unavailable') or jsonb_typeof(p_report->'checkedAt') is distinct from 'string' then
    raise exception 'INVENTORY_MONITOR_INPUT';
  end if;
  if kind in ('healthy','alert') and (jsonb_typeof(p_report->'snapshot') is distinct from 'object'
     or jsonb_typeof(p_report#>'{snapshot,overdueHolds}') is distinct from 'number'
     or jsonb_typeof(p_report#>'{snapshot,unresolvedReviews}') is distinct from 'number'
     or (p_report#>>'{snapshot,overdueHolds}')::numeric not between 0 and 1001
     or (p_report#>>'{snapshot,unresolvedReviews}')::numeric not between 0 and 1001) then raise exception 'INVENTORY_MONITOR_INPUT';end if;
  if kind='unavailable' and p_report->'snapshot' is distinct from 'null'::jsonb then raise exception 'INVENTORY_MONITOR_INPUT';end if;
  next_signature:=case when kind='alert' then 'alert:'||((p_report#>>'{snapshot,overdueHolds}')::integer>0)::text||':'||((p_report#>>'{snapshot,unresolvedReviews}')::integer>0)::text else kind end;
  select s.signature into previous from public.inventory_monitor_state s where singleton for update;
  if not found then raise exception 'INVENTORY_MONITOR_STATE';end if;
  update public.inventory_monitor_state s set signature=next_signature,last_checked_at=clock_timestamp() where singleton;
  if next_signature<>previous then
    stored:=p_report||jsonb_build_object('kind',case when kind='healthy' then 'recovered' else kind end);
    insert into public.inventory_monitor_notifications(report) values(stored);
  end if;
  delete from public.inventory_monitor_notifications where sent_at<now()-interval '30 days';
  select * into selected from public.inventory_monitor_notifications where sent_at is null and lease_until<clock_timestamp()
    order by created_at,run_key limit 1 for update skip locked;
  if not found then return null;end if;
  update public.inventory_monitor_notifications set token=gen_random_uuid(),lease_until=clock_timestamp()+interval '5 minutes'
    where run_key=selected.run_key returning * into selected;
  return jsonb_build_object('key',selected.run_key,'token',selected.token,'report',selected.report);
end $$;

create function public.finish_inventory_monitor_report(p_key uuid,p_token uuid,p_provider_id text) returns boolean
language plpgsql security invoker set search_path='' set lock_timeout='3s' set statement_timeout='5s' as $$
begin
  if p_provider_id is null or length(p_provider_id) not between 1 and 120 then raise exception 'INVENTORY_MONITOR_INPUT';end if;
  update public.inventory_monitor_notifications set sent_at=clock_timestamp(),provider_id=p_provider_id
    where run_key=p_key and token=p_token and sent_at is null;
  return found;
end $$;
revoke all on function public.claim_inventory_monitor_report(jsonb),public.finish_inventory_monitor_report(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.claim_inventory_monitor_report(jsonb),public.finish_inventory_monitor_report(uuid,uuid,text) to service_role;
commit;
