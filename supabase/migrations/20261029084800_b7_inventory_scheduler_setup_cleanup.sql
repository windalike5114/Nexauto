begin;
set local lock_timeout='3s';
drop function public.configure_release_inventory_monitor(text);
commit;
