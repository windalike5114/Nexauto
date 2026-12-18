-- Preserve all request/model ceilings. Bound lock waits and move only expired quota cleanup off the request path.
-- Inventory hold expiry remains every minute; health polling is every five minutes.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
CREATE OR REPLACE FUNCTION public.consume_fitment_quota(p_network_hash text, p_session_hash text, p_vehicle_hash text DEFAULT NULL::text, p_request_class text DEFAULT 'api'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
 SET lock_timeout TO '250ms'
AS $function$
declare
  now_epoch bigint:=floor(extract(epoch from clock_timestamp()))::bigint;
  subject text; seconds integer; start_epoch bigint; bucket_scope text; idx integer;
  requests integer; vehicles integer; delta integer; ceiling integer;
  request_limit integer:=case when p_request_class='page' then 240 else 90 end;
  remaining integer:=2147483647; vehicle_remaining integer:=2147483647; daily_remaining integer:=2147483647;
  retry_after integer:=0; reason text:=null; plans jsonb:='[]'::jsonb; plan jsonb;
begin
  if p_network_hash is null or p_network_hash !~ '^[a-f0-9]{64}$'
    or p_session_hash is null or p_session_hash !~ '^[a-f0-9]{64}$'
    or (p_vehicle_hash is not null and p_vehicle_hash !~ '^[a-f0-9]{64}$')
    or p_request_class is null or p_request_class not in ('api','page') then raise exception 'Invalid quota input' using errcode='22023'; end if;
  -- Fixed lock order; every instance/host uses the same keys and database clock.
  perform pg_advisory_xact_lock(hashtextextended('fitment-network:'||p_network_hash,0));
  perform pg_advisory_xact_lock(hashtextextended('fitment-session:'||p_session_hash,0));
  now_epoch:=floor(extract(epoch from clock_timestamp()))::bigint;
  for idx in 1..2 loop
    subject:=case when idx=1 then p_network_hash else p_session_hash end;
    foreach seconds in array array[60,3600,900,86400] loop
      start_epoch:=(now_epoch/seconds)*seconds;
      bucket_scope:=case when seconds=60 then p_request_class when seconds=3600 then 'total' else 'vehicles' end;
      select b.request_count,b.vehicle_count into requests,vehicles from public.fitment_quota_buckets b
        where b.subject_hash=subject and b.scope=bucket_scope and b.window_seconds=seconds and b.window_start=start_epoch;
      requests:=coalesce(requests,0); vehicles:=coalesce(vehicles,0); delta:=0;
      if seconds in (60,3600) then
        ceiling:=case when seconds=3600 then case when idx=1 then 24000 else 2400 end
          when idx=1 then case when p_request_class='page' then 6000 else 1800 end else request_limit end;
        if seconds=60 then remaining:=least(remaining,greatest(0,ceiling-requests-1)); end if;
        if requests>=ceiling then
          reason:='request_rate'; retry_after:=greatest(retry_after,(start_epoch+seconds-now_epoch)::integer);
        end if;
      else
        if p_vehicle_hash is not null and not exists(select 1 from public.fitment_quota_vehicles v where v.subject_hash=subject
          and v.window_seconds=seconds and v.window_start=start_epoch and v.vehicle_hash=p_vehicle_hash) then delta:=1; end if;
        ceiling:=case when seconds=900 then case when idx=1 then 300 else 24 end else case when idx=1 then 2000 else 80 end end;
        if seconds=900 then vehicle_remaining:=least(vehicle_remaining,greatest(0,ceiling-vehicles-delta));
        else daily_remaining:=least(daily_remaining,greatest(0,ceiling-vehicles-delta)); end if;
        if vehicles+delta>ceiling then
          reason:=coalesce(reason,'vehicle_quota'); retry_after:=greatest(retry_after,(start_epoch+seconds-now_epoch)::integer);
        end if;
      end if;
      plans:=plans||jsonb_build_array(jsonb_build_object('subject',subject,'scope',bucket_scope,'seconds',seconds,'start',start_epoch,'delta',delta));
    end loop;
  end loop;
  -- No partial consumption if any rule rejects. Repeated known vehicles remain allowed.
  if reason is null then
    for plan in select value from jsonb_array_elements(plans) loop
      if plan->>'scope' <> 'vehicles' or (plan->>'delta')::integer=1 then
        insert into public.fitment_quota_buckets(subject_hash,scope,window_seconds,window_start,request_count,vehicle_count,expires_at)
        values(plan->>'subject',plan->>'scope',(plan->>'seconds')::integer,(plan->>'start')::bigint,
          case when plan->>'scope'='vehicles' then 0 else 1 end,(plan->>'delta')::integer,
          to_timestamp((plan->>'start')::bigint+(plan->>'seconds')::integer+3600))
        on conflict(subject_hash,scope,window_seconds,window_start) do update set
          request_count=public.fitment_quota_buckets.request_count+excluded.request_count,
          vehicle_count=public.fitment_quota_buckets.vehicle_count+excluded.vehicle_count;
      end if;
      if (plan->>'delta')::integer=1 then
        insert into public.fitment_quota_vehicles values(plan->>'subject',(plan->>'seconds')::integer,
          (plan->>'start')::bigint,p_vehicle_hash,to_timestamp((plan->>'start')::bigint+(plan->>'seconds')::integer+3600))
          on conflict do nothing;
      end if;
    end loop;

  end if;
  return jsonb_build_object('allowed',reason is null,'reason',reason,'retry_after',greatest(1,retry_after),
    'request_limit',request_limit,'remaining',remaining,'reset_after',60-(now_epoch%60),
    'vehicle_limit',24,'vehicle_remaining',case when vehicle_remaining=2147483647 then 24 else vehicle_remaining end,
    'daily_vehicle_limit',80,'daily_vehicle_remaining',case when daily_remaining=2147483647 then 80 else daily_remaining end);
end;
$function$;
create or replace function public.cleanup_fitment_quota(p_limit integer default 1000)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp
set lock_timeout='250ms' as $cleanup$
declare removed_vehicles integer; removed_buckets integer;
begin
  if p_limit<1 or p_limit>5000 or p_limit is null then raise exception 'Invalid cleanup limit' using errcode='22023'; end if;
  delete from public.fitment_quota_vehicles where ctid in
    (select ctid from public.fitment_quota_vehicles where expires_at<statement_timestamp() order by expires_at limit p_limit for update skip locked);
  get diagnostics removed_vehicles=row_count;
  delete from public.fitment_quota_buckets where ctid in
    (select ctid from public.fitment_quota_buckets where expires_at<statement_timestamp() order by expires_at limit p_limit for update skip locked);
  get diagnostics removed_buckets=row_count;
  return jsonb_build_object('vehicles',removed_vehicles,'buckets',removed_buckets);
end;
$cleanup$;
revoke all on function public.cleanup_fitment_quota(integer) from public,anon,authenticated;
grant execute on function public.cleanup_fitment_quota(integer) to service_role;
do $schedule$
declare monitor_id bigint;
begin
  if to_regprocedure('cron.schedule(text,text,text)') is not null then
    perform cron.schedule('nexauto-quota-cleanup','*/5 * * * *','select public.cleanup_fitment_quota(1000);');
    select jobid into monitor_id from cron.job where jobname='nexauto-inventory-monitor';
    if monitor_id is not null then perform cron.alter_job(monitor_id,schedule := '*/5 * * * *'); end if;
  end if;
end;
$schedule$;
notify pgrst,'reload schema';
commit;
