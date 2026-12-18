begin;
set local lock_timeout='3s';
create schema nexauto_archive;
revoke all on schema nexauto_archive from public,anon,authenticated,service_role;
create table nexauto_archive.historical_orders (
  order_id uuid primary key,
  batch text not null,
  reason text not null check(reason in ('no_verified_payment','sandbox_payment')),
  order_snapshot jsonb not null,
  related_snapshots jsonb not null,
  archived_at timestamptz not null default now()
);
alter table nexauto_archive.historical_orders enable row level security;
revoke all on nexauto_archive.historical_orders from public,anon,authenticated,service_role;
commit;
