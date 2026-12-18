begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create function public.configure_release_inventory_monitor(p_secret text) returns uuid
language plpgsql security invoker set search_path='' as $$
begin
  if p_secret is null or length(p_secret) not between 32 and 256 then raise exception 'INVENTORY_MONITOR_INPUT';end if;
  return vault.create_secret(p_secret,'nexauto_inventory_monitor_secret','NexAuto authenticated minute inventory monitor');
end $$;
revoke all on function public.configure_release_inventory_monitor(text) from public,anon,authenticated;
grant execute on function public.configure_release_inventory_monitor(text) to service_role;
commit;
