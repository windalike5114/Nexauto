begin;

-- Only aggregate operational state is retained. No customer/order identifiers.
create table public.ops_monitor_runs (
  run_key text primary key check (run_key ~ '^ops:v1:(health|test):[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  report jsonb not null check (jsonb_typeof(report) = 'object'),
  token uuid not null default gen_random_uuid(),
  lease_until timestamptz not null default now() + interval '5 minutes',
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  provider_id text
);
alter table public.ops_monitor_runs enable row level security;
revoke all on public.ops_monitor_runs from public, anon, authenticated;
grant select, insert, update, delete on public.ops_monitor_runs to service_role;

create function public.operational_health_snapshot() returns jsonb
language sql security invoker set search_path = '' set statement_timeout = '5s' as $fn$
  select jsonb_build_object(
    'staleQuota', least(1001,
      (select count(*) from (select 1 from public.fitment_quota_buckets where expires_at < now() - interval '1 hour' limit 1001) q)
      + (select count(*) from (select 1 from public.fitment_quota_vehicles where expires_at < now() - interval '1 hour' limit 1001) q)),
    'stuckWebhooks', (select count(*) from (select 1 from public.stripe_webhook_events
      where retryable and status in ('received','processing','failed_retryable','processed_deferred')
      and coalesce(last_attempted_at,first_received_at) < now() - interval '15 minutes' limit 1001) q),
    'stuckEmails', (select count(*) from (select 1 from public.email_events
      where type <> 'operational_alert' and status in ('queued','pending','sending','failed_retryable','delayed')
      and coalesce(last_attempted_at,created_at) < now() - interval '15 minutes' limit 1001) q),
    'waitingLocks', (select count(*) from (select 1 from pg_catalog.pg_locks where not granted and database =
      (select oid from pg_catalog.pg_database where datname = current_database()) limit 1001) q)
  );
$fn$;

create function public.claim_operational_report(p_key text, p_report jsonb) returns jsonb
language plpgsql security invoker set search_path = '' set statement_timeout = '5s' as $fn$
declare claimed public.ops_monitor_runs;
begin
  if octet_length(p_report::text) > 2048 or p_report->>'day' is distinct from right(p_key,10)
     or jsonb_typeof(p_report->'issues') is distinct from 'array' or jsonb_typeof(p_report->'test') is distinct from 'boolean'
     or (p_report->>'test')::boolean is distinct from (p_key like 'ops:v1:test:%') then
    raise exception 'Invalid operational report';
  end if;
  delete from public.ops_monitor_runs where created_at < now() - interval '30 days';
  insert into public.ops_monitor_runs(run_key,report) values(p_key,p_report)
    on conflict(run_key) do update set token = gen_random_uuid(), lease_until = now() + interval '5 minutes'
    where ops_monitor_runs.sent_at is null and ops_monitor_runs.lease_until < now()
      and ((ops_monitor_runs.report->>'test')::boolean or jsonb_array_length(ops_monitor_runs.report->'issues') > 0)
    returning * into claimed;
  if not found then return null; end if;
  return jsonb_build_object('token',claimed.token,'report',claimed.report);
end;
$fn$;

create function public.finish_operational_report(p_key text, p_token uuid, p_provider_id text) returns boolean
language plpgsql security invoker set search_path = '' set statement_timeout = '5s' as $fn$
begin
  if length(p_provider_id) not between 1 and 120 then raise exception 'Invalid provider acknowledgement'; end if;
  update public.ops_monitor_runs set sent_at = now(), provider_id = p_provider_id
    where run_key = p_key and token = p_token and sent_at is null;
  return found;
end;
$fn$;
revoke all on function public.operational_health_snapshot(), public.claim_operational_report(text,jsonb),
  public.finish_operational_report(text,uuid,text) from public, anon, authenticated;
grant execute on function public.operational_health_snapshot(), public.claim_operational_report(text,jsonb),
  public.finish_operational_report(text,uuid,text) to service_role;
commit;
