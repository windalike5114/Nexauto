-- Additive only. Apply independently; never replay historical migrations.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
create table public.checkout_attempts (
  subject_hash text not null check(subject_hash ~ '^[a-f0-9]{64}$'),
  request_key text not null check(length(request_key) between 1 and 120),
  request_hash text not null check(request_hash ~ '^[a-f0-9]{64}$'),
  order_id uuid not null unique references public.orders(id),
  payment_json text not null check(length(payment_json) between 2 and 262144),
  session_id text unique,
  checkout_url text,
  created_at timestamptz not null default now(),
  primary key(subject_hash,request_key),
  check((session_id is null)=(checkout_url is null))
);
alter table public.checkout_attempts enable row level security;
revoke all on public.checkout_attempts from public,anon,authenticated;
grant select,insert,update on public.checkout_attempts to service_role;

create function public.find_checkout_attempt(p_subject_hash text,p_request_key text,p_request_hash text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare a public.checkout_attempts;
begin
  select * into a from public.checkout_attempts where subject_hash=p_subject_hash and request_key=p_request_key;
  if not found then return null; end if;
  if a.request_hash<>p_request_hash then raise exception 'CHECKOUT_CONFLICT'; end if;
  return jsonb_build_object('order_id',a.order_id,'order_number',(select order_number from public.orders where id=a.order_id),
    'payment_json',a.payment_json,'created_at',a.created_at,'session_id',a.session_id,'checkout_url',a.checkout_url);
end $$;

create function public.prepare_checkout_attempt(p_subject_hash text,p_request_key text,p_request_hash text,p_order jsonb,p_items jsonb,p_vehicle jsonb,p_payment_json text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb; new_order uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_subject_hash||':'||p_request_key,0));
  result:=public.find_checkout_attempt(p_subject_hash,p_request_key,p_request_hash);
  if result is not null then return result; end if;
  if jsonb_typeof(p_order)<>'object' or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 100
     or p_order->>'currency'<>'nzd' or p_order->>'status'<>'pending' or (p_order->>'subtotal')::numeric<0 then
    raise exception 'Invalid checkout draft';
  end if;
  -- Explicit columns preserve existing defaults, triggers and order-number policy.
  insert into public.orders(email,customer_name,shipping_address,items_snapshot,checkout_version,pricing_version,pricing_snapshot,reward_state,subtotal,currency,status)
  values(p_order->>'email',p_order->>'customer_name',p_order->'shipping_address',p_order->'items_snapshot',p_order->>'checkout_version',p_order->>'pricing_version',p_order->'pricing_snapshot',p_order->'reward_state',(p_order->>'subtotal')::numeric,'nzd','pending') returning id into new_order;
  insert into public.order_items(order_id,product_id,variant_id,sku,product_name,attributes,qty,unit_price,line_subtotal,line_discount,line_total,source_line_key,vehicle_catalog_application_id,wiper_set_id,vehicle_snapshot,product_snapshot)
  select new_order,x.product_id,x.variant_id,x.sku,x.product_name,x.attributes,x.qty,x.unit_price,x.line_subtotal,x.line_discount,x.line_total,x.source_line_key,x.vehicle_catalog_application_id,x.wiper_set_id,x.vehicle_snapshot,x.product_snapshot
  from jsonb_to_recordset(p_items) as x(product_id uuid,variant_id uuid,sku text,product_name text,attributes jsonb,qty integer,unit_price numeric,line_subtotal numeric,line_discount numeric,line_total numeric,source_line_key text,vehicle_catalog_application_id text,wiper_set_id uuid,vehicle_snapshot jsonb,product_snapshot jsonb);
  if p_vehicle is not null and p_vehicle<>'null'::jsonb then
    insert into public.order_vehicle_snapshots(order_id,vehicle_catalog_application_id,make_snapshot,model_snapshot,year)
    values(new_order,p_vehicle->>'vehicle_catalog_application_id',p_vehicle->>'make_snapshot',p_vehicle->>'model_snapshot',(p_vehicle->>'year')::integer);
  end if;
  insert into public.checkout_attempts(subject_hash,request_key,request_hash,order_id,payment_json)
  values(p_subject_hash,p_request_key,p_request_hash,new_order,p_payment_json);
  return public.find_checkout_attempt(p_subject_hash,p_request_key,p_request_hash);
end $$;

create function public.finish_checkout_attempt(p_subject_hash text,p_request_key text,p_request_hash text,p_order_id uuid,p_session_id text,p_checkout_url text)
returns void language plpgsql security invoker set search_path='' as $$
declare a public.checkout_attempts;
begin
  select * into a from public.checkout_attempts where subject_hash=p_subject_hash and request_key=p_request_key for update;
  if not found or a.order_id<>p_order_id or a.request_hash<>p_request_hash or (a.session_id is not null and a.session_id<>p_session_id) then raise exception 'CHECKOUT_CONFLICT'; end if;
  if p_session_id is null or length(p_session_id) not between 1 and 255 or p_checkout_url !~ '^https://' then raise exception 'Invalid payment reference'; end if;
  update public.orders set stripe_session_id=p_session_id,updated_at=now() where id=p_order_id and (stripe_session_id is null or stripe_session_id=p_session_id);
  if not found then raise exception 'CHECKOUT_CONFLICT'; end if;
  update public.checkout_attempts set session_id=p_session_id,checkout_url=p_checkout_url where subject_hash=p_subject_hash and request_key=p_request_key;
end $$;
revoke all on function public.find_checkout_attempt(text,text,text) from public,anon,authenticated;
revoke all on function public.prepare_checkout_attempt(text,text,text,jsonb,jsonb,jsonb,text) from public,anon,authenticated;
revoke all on function public.finish_checkout_attempt(text,text,text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.find_checkout_attempt(text,text,text) to service_role;
grant execute on function public.prepare_checkout_attempt(text,text,text,jsonb,jsonb,jsonb,text) to service_role;
grant execute on function public.finish_checkout_attempt(text,text,text,uuid,text,text) to service_role;
create function public.finalise_checkout_payment(p_order_id uuid,p_session_id text,p_payment_intent_id text,p_currency text,p_amount_minor bigint,p_patch jsonb)
returns text language plpgsql security invoker set search_path='' as $$
declare o public.orders; number text; snapshot jsonb; vehicle jsonb; rear text;
begin
  select * into o from public.orders where id=p_order_id for update;
  if not found then raise exception 'CHECKOUT_ORDER_NOT_FOUND'; end if;
  if p_session_id is null or length(p_session_id) not between 1 and 255 then raise exception 'CHECKOUT_SESSION_MISMATCH'; end if;
  if o.status in ('refunded','cancelled','failed') then raise exception 'CHECKOUT_STATE_CONFLICT'; end if;
  if o.stripe_session_id is not null and o.stripe_session_id<>p_session_id then raise exception 'CHECKOUT_SESSION_MISMATCH'; end if;
  if o.stripe_payment_intent_id is not null and o.stripe_payment_intent_id is distinct from p_payment_intent_id then raise exception 'CHECKOUT_PAYMENT_MISMATCH'; end if;
  if p_currency is null or lower(p_currency)<>lower(o.currency) or p_amount_minor is null or p_amount_minor<>round(o.subtotal*100)::bigint
     or p_patch#>>'{stripe,payment_status}' is distinct from 'paid' then raise exception 'CHECKOUT_AMOUNT_MISMATCH'; end if;
  if o.status='paid' then return o.order_number; end if;
  if jsonb_typeof(o.items_snapshot->'items') is distinct from 'array' or jsonb_array_length(o.items_snapshot->'items')=0 then raise exception 'CHECKOUT_SNAPSHOT_INVALID'; end if;
  number:=public.allocate_nex_order_number(p_order_id);
  snapshot:=o.items_snapshot||jsonb_build_object('order_number',number,'stripe',p_patch->'stripe','checkout_state','paid');
  -- Materialise every dependent row before publishing paid, in the same transaction.
  insert into public.order_items(order_id,product_id,variant_id,sku,product_name,attributes,qty,unit_price,line_subtotal,line_discount,line_total,source_line_key,vehicle_catalog_application_id,wiper_set_id,vehicle_snapshot,product_snapshot)
  select p_order_id,
    case when x.value->>'product_id' ~ '^[a-fA-F0-9-]{36}$' then (x.value->>'product_id')::uuid end,
    case when x.value->>'product_id' not in ('wiper_set','wiper_rear_addon') and x.value->>'variant_id' ~ '^[a-fA-F0-9-]{36}$' then (x.value->>'variant_id')::uuid end,
    x.value->>'sku',x.value->>'product_name',coalesce(x.value->'attributes','{}'::jsonb)||jsonb_build_object('logical_product_id',x.value->>'product_id','logical_variant_id',x.value->>'variant_id','finalisation_line_key',coalesce(x.value->>'source_line_key',x.value#>>'{attributes,finalisation_line_key}','line-'||(x.ordinality-1)::text||'-'||(x.value->>'sku'))),
    (x.value->>'qty')::integer,(x.value->>'unit_price')::numeric,coalesce((x.value->>'line_subtotal')::numeric,(x.value->>'unit_price')::numeric*(x.value->>'qty')::integer),coalesce((x.value->>'line_discount')::numeric,(x.value->>'bundle_discount')::numeric,0),(x.value->>'line_total')::numeric,
    coalesce(x.value->>'source_line_key',x.value#>>'{attributes,finalisation_line_key}','line-'||(x.ordinality-1)::text||'-'||(x.value->>'sku')),
    x.value->>'vehicle_catalog_application_id',case when x.value->>'product_id'='wiper_set' and x.value->>'variant_id' ~ '^[a-fA-F0-9-]{36}$' then (x.value->>'variant_id')::uuid end,x.value->'vehicle_snapshot',x.value->'product_snapshot'
  from jsonb_array_elements(o.items_snapshot->'items') with ordinality x(value,ordinality)
  on conflict(order_id,source_line_key) do nothing;
  vehicle:=o.items_snapshot->'vehicle';
  if vehicle->>'make' is not null and vehicle->>'model' is not null and vehicle->>'year' is not null and not exists(select 1 from public.order_vehicle_snapshots where order_id=p_order_id) then
    insert into public.order_vehicle_snapshots(order_id,vehicle_catalog_application_id,make_snapshot,model_snapshot,year)
    values(p_order_id,case when vehicle->>'k'='canonical' then vehicle->>'a' end,vehicle->>'make',vehicle->>'model',(vehicle->>'year')::integer);
  end if;
  select value#>>'{attributes,rear_length}' into rear from jsonb_array_elements(o.items_snapshot->'items') where value->>'product_id'='wiper_rear_addon' limit 1;
  if not exists(select 1 from public.order_wiper_fulfillment where order_id=p_order_id) then
    insert into public.order_wiper_fulfillment(order_id,order_item_id,vehicle_catalog_application_id,wiper_set_id,driver_length_in,passenger_length_in,rear_length_in,connector_status)
    select p_order_id,i.id,i.vehicle_catalog_application_id,i.wiper_set_id,
      nullif(regexp_replace(i.attributes->>'driver_length','[^0-9.]','','g'),'')::numeric,
      nullif(regexp_replace(i.attributes->>'passenger_length','[^0-9.]','','g'),'')::numeric,
      nullif(regexp_replace(rear,'[^0-9.]','','g'),'')::numeric,'pending'
    from public.order_items i where i.order_id=p_order_id and i.attributes->>'logical_product_id'='wiper_set';
  end if;
  update public.orders set email=coalesce(p_patch->>'email',o.email),customer_name=coalesce(p_patch->>'customer_name',o.customer_name),
    shipping_address=coalesce(p_patch->'shipping_address',o.shipping_address),billing_address=coalesce(p_patch->'billing_address','{}'::jsonb),
    items_snapshot=snapshot,pricing_snapshot=snapshot->'pricing',reward_state=snapshot->'reward_state',
    status='paid',stripe_session_id=p_session_id,stripe_payment_intent_id=p_payment_intent_id,updated_at=now() where id=p_order_id;
  return number;
end $$;
revoke all on function public.finalise_checkout_payment(uuid,text,text,text,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.finalise_checkout_payment(uuid,text,text,text,bigint,jsonb) to service_role;
commit;
