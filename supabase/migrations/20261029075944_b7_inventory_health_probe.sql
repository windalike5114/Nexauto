-- Local candidate: apply only after frozen B4/B7 and their release checks.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
create index inventory_reviews_unresolved on public.inventory_payment_reviews(created_at) where resolution is null;
create function public.inventory_health_snapshot() returns jsonb
language sql security invoker set search_path='' set lock_timeout='3s' set statement_timeout='5s' as $$
  select jsonb_build_object(
    'overdueHolds',(select count(*) from (
      select 1 from public.inventory_holds where state='reserved'
      and expires_at<=clock_timestamp()-interval '2 minutes' limit 1001
    ) overdue),
    'unresolvedReviews',(select count(*) from (
      select 1 from public.inventory_payment_reviews where resolution is null limit 1001
    ) reviews)
  );
$$;
revoke all on function public.inventory_health_snapshot() from public,anon,authenticated;
grant execute on function public.inventory_health_snapshot() to service_role;
commit;
