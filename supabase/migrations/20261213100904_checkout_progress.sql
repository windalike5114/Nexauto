begin;

create table public.checkout_progress (
  subject_hash text primary key check (subject_hash ~ '^[a-f0-9]{64}$'),
  email text not null check (length(email) between 3 and 254),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 100),
  delivery jsonb check (delivery is null or jsonb_typeof(delivery) = 'object'),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  order_id uuid references public.orders(id) on delete cascade
);
alter table public.checkout_progress enable row level security;
revoke all on public.checkout_progress from public, anon, authenticated;
grant select, insert, update, delete on public.checkout_progress to service_role;
create index checkout_progress_expiry on public.checkout_progress(expires_at);

create function public.save_checkout_progress(
  p_subject text, p_revision integer, p_email text, p_items jsonb, p_delivery jsonb
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare saved public.checkout_progress;
begin
  if p_revision < 0 or p_subject is null or p_subject !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid checkout progress';
  end if;
  -- Lock one subject before checking the revision, including first-save races.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_subject, 0));
  select * into saved from public.checkout_progress where subject_hash = p_subject for update;
  if found then
    if saved.order_id is not null or saved.expires_at <= now() then
      if p_revision <> 0 then return null; end if;
      update public.checkout_progress set email = p_email, items = p_items, delivery = p_delivery,
        revision = revision + 1, created_at = now(), updated_at = now(),
        expires_at = now() + interval '7 days', order_id = null
      where subject_hash = p_subject returning * into saved;
    else
      if saved.revision <> p_revision then return null; end if;
      update public.checkout_progress set email = p_email, items = p_items, delivery = p_delivery,
        revision = revision + 1, updated_at = now()
      where subject_hash = p_subject returning * into saved;
    end if;
  else
    if p_revision <> 0 then return null; end if;
    insert into public.checkout_progress(subject_hash, email, items, delivery)
      values(p_subject, p_email, p_items, p_delivery) returning * into saved;
  end if;
  return to_jsonb(saved) - 'subject_hash';
end;
$$;
revoke all on function public.save_checkout_progress(text, integer, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.save_checkout_progress(text, integer, text, jsonb, jsonb) to service_role;

do $schedule$
begin
  if to_regnamespace('cron') is not null then
    perform cron.schedule('nexauto-checkout-progress-retention', '23 * * * *',
      $cleanup$delete from public.checkout_progress where expires_at <= now();$cleanup$);
  end if;
end;
$schedule$;
commit;
