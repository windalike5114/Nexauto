begin;

create table public.site_browser_events (
  id uuid primary key,
  visit_id uuid not null,
  page_id uuid not null,
  name text not null check (name in (
    'page_view','page_active','vehicle_selected','add_to_cart','remove_from_cart','checkout_started',
    'address_invalid','coupon_applied','coupon_failed','checkout_connection_error',
    'checkout_returned','exit_feedback'
  )),
  path text not null check (length(path) <= 160),
  channel text not null check (channel in ('facebook','instagram','google','email','direct','other')),
  device text not null check (device in ('mobile','desktop')),
  campaign text check (length(campaign) <= 48),
  seconds integer check (seconds between 1 and 30),
  reason text check (reason in ('fitment','price','delivery','payment','later','other')),
  occurred_at timestamptz not null default now()
);

create table public.site_checkout_events (
  id text primary key check (length(id) <= 180),
  visit_id uuid,
  order_id uuid references public.orders(id) on delete cascade,
  name text not null check (name in (
    'checkout_submitted','checkout_error','payment_session_created','payment_failed',
    'payment_expired','payment_processing','payment_succeeded','payment_sync_error'
  )),
  reason text check (length(reason) <= 64),
  occurred_at timestamptz not null default now()
);

create index site_browser_events_time on public.site_browser_events (occurred_at);
create index site_browser_events_visit on public.site_browser_events (visit_id, occurred_at);
create index site_checkout_events_time on public.site_checkout_events (occurred_at);
create index site_checkout_events_visit on public.site_checkout_events (visit_id) where visit_id is not null;
create index site_checkout_events_order on public.site_checkout_events (order_id, name) where order_id is not null;

alter table public.site_browser_events enable row level security;
alter table public.site_checkout_events enable row level security;
revoke all on public.site_browser_events, public.site_checkout_events from public, anon, authenticated;
grant select, insert on public.site_browser_events, public.site_checkout_events to service_role;

create function public.site_analytics_overview(p_days integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with boundary as (
    select now() - make_interval(days => case when p_days = 30 then 30 else 7 end) as since
  ), browser as (
    select e.* from public.site_browser_events e, boundary where e.occurred_at >= boundary.since
  ), first_page as (
    select distinct on (visit_id) visit_id, channel, device, campaign, path, occurred_at
    from browser where name = 'page_view' order by visit_id, occurred_at, id
  ), checkout as (
    select e.* from public.site_checkout_events e, boundary where e.occurred_at >= boundary.since
  ), activity as (
    select visit_id,
      bool_or(name = 'page_view' and (path = '/products' or path ~ '^/(wipers|bulbs|oil-filters|brake-pads)/')) as products,
      bool_or(name = 'add_to_cart') as carts,
      bool_or(name = 'checkout_started' or (name = 'page_view' and path = '/checkout')) as checkout
    from browser group by visit_id
  ), linked_orders as (
    select distinct visit_id, order_id from checkout where name = 'payment_session_created'
      and visit_id is not null and order_id is not null
  ), paid_visits as (
    select distinct l.visit_id from linked_orders l join public.orders o on o.id = l.order_id
      where o.status in ('paid','refunded') or exists (
        select 1 from public.site_checkout_events e where e.order_id = l.order_id and e.name = 'payment_succeeded'
      )
  ), handed_off as (
    select distinct visit_id from linked_orders
  ), funnel as (
    select f.channel, f.device, f.campaign,
      count(*) as visits, count(*) filter (where a.products) as products,
      count(*) filter (where a.carts) as carts, count(*) filter (where a.checkout) as checkout,
      count(h.visit_id) as "handedOff", count(p.visit_id) as paid
    from first_page f join activity a using (visit_id)
    left join handed_off h using (visit_id) left join paid_visits p using (visit_id)
    group by grouping sets ((f.channel, f.device, f.campaign), ())
  ), page_totals as (
    select path, count(*) filter (where name = 'page_view') as views,
      coalesce(sum(seconds),0) as "activeSeconds"
    from browser where name in ('page_view','page_active') group by path
    having count(*) filter (where name = 'page_view') > 0
    order by views desc, path limit 25
  ), event_totals as (
    select name, count(*) as count from (
      select name from browser where name <> 'page_active'
      union all select name from checkout
    ) events group by name
  ), order_rows as (
    select o.id as "orderId", h.visit_id as "visitId", o.order_number as "orderNumber",
      o.subtotal as total, o.created_at as "createdAt",
      case
        when o.status = 'refunded' then 'refunded'
        when o.status = 'paid' then 'paid'
        when p.name = 'payment_succeeded' then 'paid_awaiting_sync'
        when p.name = 'payment_processing' then 'processing'
        when o.status = 'cancelled' then 'cancelled'
        when p.name = 'payment_failed' or o.status = 'failed' then 'failed'
        when p.name = 'payment_expired' or o.items_snapshot->>'checkout_state' = 'checkout_expired' then 'expired'
        when o.stripe_session_id is not null then 'open'
        else 'session_missing'
      end as status,
      case when o.status in ('paid','refunded') then null else p.reason end as reason
    from public.orders o
    left join lateral (
      select e.visit_id from public.site_checkout_events e where e.order_id = o.id
        and e.name = 'payment_session_created' and e.visit_id is not null order by occurred_at desc limit 1
    ) h on true
    left join lateral (
      select e.name, e.reason from public.site_checkout_events e where e.order_id = o.id
        and e.name in ('payment_failed','payment_expired','payment_processing','payment_succeeded')
      order by case when name = 'payment_succeeded' then 0 else 1 end, occurred_at desc, id limit 1
    ) p on true
    where o.created_at >= (select since from boundary)
  ), recent as (
    select * from (
      select * from order_rows
      union all
      select order_id, visit_id, null::text, null::numeric, occurred_at, 'checkout_error', reason
      from checkout where name = 'checkout_error'
    ) r order by "createdAt" desc limit 50
  )
  select jsonb_build_object(
    'funnel',(select to_jsonb(f) - 'channel' - 'device' - 'campaign' from funnel f where channel is null),
    'sources',coalesce((select jsonb_agg(to_jsonb(s) order by visits desc, channel, device, campaign)
      from (select * from funnel where channel is not null order by visits desc, channel, device, campaign limit 100) s),'[]'),
    'pages',coalesce((select jsonb_agg(to_jsonb(p) order by views desc, path) from page_totals p),'[]'),
    'events',coalesce((select jsonb_agg(to_jsonb(e) order by name) from event_totals e),'[]'),
    'feedback',coalesce((select jsonb_agg(to_jsonb(f) order by count desc, reason) from (
      select reason, count(distinct visit_id) as count from browser where name = 'exit_feedback'
        and reason is not null group by reason
    ) f),'[]'),
    'visits',coalesce((select jsonb_agg(to_jsonb(v) order by "startedAt" desc) from (
      select visit_id as "visitId", occurred_at as "startedAt", path, channel, device
      from first_page order by occurred_at desc, visit_id limit 25
    ) v),'[]'),
    'checkouts',(select jsonb_build_object(
      'orders', count(*), 'paid', count(*) filter (where status = 'paid'),
      'open', count(*) filter (where status = 'open'), 'expired', count(*) filter (where status = 'expired'),
      'errors', (select count(*) from checkout where name = 'checkout_error'),
      'failures', (select count(*) from checkout where name = 'payment_failed')
    ) from order_rows),
    'recent',coalesce((select jsonb_agg(to_jsonb(r) order by "createdAt" desc) from recent r),'[]')
  );
$$;

create function public.site_analytics_visit(p_visit uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with browser as (
    select * from public.site_browser_events where visit_id = p_visit
      and occurred_at >= now() - interval '90 days'
  ), links as (
    select distinct order_id from public.site_checkout_events where visit_id = p_visit and order_id is not null
      and occurred_at >= now() - interval '90 days'
  ), pages as (
    select page_id as "pageId", path,
      min(occurred_at) filter (where name = 'page_view') as "viewedAt",
      coalesce(sum(seconds),0) as "activeSeconds"
    from browser where name in ('page_view','page_active') group by page_id,path
    having count(*) filter (where name = 'page_view') > 0
    order by "viewedAt",page_id limit 300
  ), timeline as (
    select * from (
      select name, occurred_at as at, path, reason, null::uuid as "orderId" from browser
        where name <> 'page_active'
      union all
      select name, occurred_at, null, reason, order_id from public.site_checkout_events
        where (visit_id = p_visit or (visit_id is null and order_id in (select order_id from links)))
          and occurred_at >= now() - interval '90 days'
    ) e order by at asc limit 500
  )
  select jsonb_build_object(
    'startedAt', f.occurred_at, 'channel', f.channel, 'device', f.device, 'campaign', f.campaign,
    'path', coalesce((select jsonb_agg(to_jsonb(p) order by "viewedAt","pageId") from pages p),'[]'),
    'timeline', coalesce((select jsonb_agg(to_jsonb(e) order by at) from timeline e),'[]')
  ) from (select * from browser where name = 'page_view' order by occurred_at,id limit 1) f;
$$;

revoke all on function public.site_analytics_overview(integer), public.site_analytics_visit(uuid)
  from public, anon, authenticated;
grant execute on function public.site_analytics_overview(integer), public.site_analytics_visit(uuid) to service_role;

do $schedule$
begin
  if to_regnamespace('cron') is not null then
    perform cron.schedule('nexauto-site-analytics-retention', '17 14 * * *', $cleanup$
      delete from public.site_browser_events where occurred_at < now() - interval '90 days';
      delete from public.site_checkout_events where occurred_at < now() - interval '90 days';
    $cleanup$);
  end if;
end;
$schedule$;
commit;
