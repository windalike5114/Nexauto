begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
create table public.release_checkout_control (
  singleton boolean primary key default true check(singleton),
  active boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.release_checkout_control(singleton) values(true);
alter table public.release_checkout_control enable row level security;
revoke all on public.release_checkout_control from public,anon,authenticated;
grant select on public.release_checkout_control to service_role;
create function public.guard_release_checkout() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.status='pending' and coalesce((select active from public.release_checkout_control where singleton),true) then
    raise exception 'CHECKOUT_MAINTENANCE';
  end if;
  return new;
end $$;
revoke all on function public.guard_release_checkout() from public,anon,authenticated;
create trigger release_checkout_guard before insert on public.orders
for each row execute function public.guard_release_checkout();
commit;
