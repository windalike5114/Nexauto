-- Local B7 candidate only. Requires B4; never replay historical migrations.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
do $$ begin
  if to_regclass('public.checkout_attempts') is null then raise exception 'B7_REQUIRES_B4'; end if;
  if exists(select 1 from public.orders where status='pending') then raise exception 'INVENTORY_PENDING_RECONCILIATION_REQUIRED';end if;
  if exists(select 1 from public.product_variants where stock is null or stock<0) then raise exception 'INVENTORY_PREFLIGHT'; end if;
  if exists(select 1 from public.product_variants where sku ~ '^(WPFP[0-9]{4}|WPR[0-9]{1,2})$') then raise exception 'INVENTORY_WIPER_NAMESPACE_COLLISION';end if;
end $$;
create table public.inventory_units(
  unit_key text primary key check(length(unit_key) between 1 and 160),
  variant_id uuid unique references public.product_variants(id),
  label text not null,
  on_hand integer not null check(on_hand>=0),
  reserved integer not null default 0 check(reserved>=0 and reserved<=on_hand),
  revision bigint not null default 0 check(revision>=0),
  enabled boolean not null default true
);
create table public.inventory_offer_components(
  sku text not null, unit_key text not null references public.inventory_units(unit_key),
  quantity integer not null check(quantity between 1 and 100),
  primary key(sku,unit_key)
);
create index inventory_components_unit on public.inventory_offer_components(unit_key);
create table public.inventory_holds(
  order_id uuid primary key references public.orders(id),
  state text not null check(state in ('reserved','committed','released','review')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index inventory_holds_expiry on public.inventory_holds(expires_at) where state='reserved';
create table public.inventory_hold_lines(
  order_id uuid not null references public.inventory_holds(order_id), sku text not null,
  quantity integer not null check(quantity>0), received integer not null default 0 check(received>=0 and received<=quantity),
  primary key(order_id,sku)
);
create table public.inventory_hold_components(
  order_id uuid not null, sku text not null, unit_key text not null references public.inventory_units(unit_key),
  per_item integer not null check(per_item>0),
  primary key(order_id,sku,unit_key),foreign key(order_id,sku) references public.inventory_hold_lines(order_id,sku)
);
create index inventory_hold_components_unit on public.inventory_hold_components(unit_key);
create table public.inventory_movements(
  id uuid primary key default gen_random_uuid(), unit_key text not null references public.inventory_units(unit_key),
  order_id uuid references public.orders(id), kind text not null check(kind in ('reserve','commit','release','receive','adjust','review_fulfil')),
  on_hand_delta integer not null, reserved_delta integer not null, reference text, created_at timestamptz not null default now()
);
create index inventory_movements_order on public.inventory_movements(order_id);
create table public.inventory_commands(reference text primary key,payload jsonb not null,result jsonb not null);
create table public.inventory_payment_reviews(
  order_id uuid primary key references public.orders(id),
  session_id text not null,payment_intent_id text,currency text not null,amount_minor bigint not null,
  payment_patch jsonb not null,reason text not null,resolution text check(resolution in ('fulfilled','refunded')),
  created_at timestamptz not null default now(),resolved_at timestamptz
);
create table public.inventory_refunds(
  refund_id text primary key,order_id uuid not null references public.orders(id),
  amount_minor bigint not null check(amount_minor>0),currency text not null,created_at timestamptz not null default now()
);
alter table public.orders add column inventory_state text check(inventory_state in ('reserved','committed','released','review'));
insert into public.inventory_units(unit_key,variant_id,label,on_hand)
select 'variant:'||id,id,sku,stock from public.product_variants;
insert into public.inventory_offer_components(sku,unit_key,quantity)
select sku,'variant:'||id,1 from public.product_variants;
insert into public.inventory_movements(unit_key,kind,on_hand_delta,reserved_delta,reference)
select unit_key,'adjust',on_hand,0,'migration:initial-stock' from public.inventory_units;
-- Wiper quantities are unknown until counted. Core BOM follows the owner's blade-length policy.

create function public.inventory_project_stock() returns trigger language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
begin
  if new.variant_id is not null then
    update public.product_variants set stock=new.on_hand-new.reserved,updated_at=now() where id=new.variant_id;
  end if;
  return new;
end $$;
create trigger inventory_project_stock after update of on_hand,reserved on public.inventory_units for each row execute function public.inventory_project_stock();
create function public.inventory_guard_variant() returns trigger language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare u public.inventory_units;
begin
  select * into u from public.inventory_units where variant_id=old.id;
  if found and (new.stock<>u.on_hand-u.reserved or new.sku<>old.sku) then raise exception 'INVENTORY_USE_VERSIONED_UPDATE'; end if;
  return new;
end $$;
create trigger inventory_guard_variant before update of stock,sku on public.product_variants for each row execute function public.inventory_guard_variant();
create function public.inventory_new_variant() returns trigger language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
begin
  insert into public.inventory_units(unit_key,variant_id,label,on_hand) values('variant:'||new.id,new.id,new.sku,new.stock);
  insert into public.inventory_offer_components values(new.sku,'variant:'||new.id,1);
  insert into public.inventory_movements(unit_key,kind,on_hand_delta,reserved_delta,reference) values('variant:'||new.id,'adjust',new.stock,0,'variant:initial-stock');
  return new;
end $$;
create trigger inventory_new_variant after insert on public.product_variants for each row execute function public.inventory_new_variant();

create function public.reserve_inventory_order(p_order_id uuid,p_expires_at timestamptz) returns void language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare r record; u public.inventory_units;
begin
  perform 1 from public.orders where id=p_order_id and status='pending' for update;
  if not found then raise exception 'INVENTORY_ORDER_STATE'; end if;
  if exists(select 1 from public.inventory_holds where order_id=p_order_id) then return; end if;
  for r in select distinct sku from public.order_items where order_id=p_order_id order by sku loop
    perform pg_advisory_xact_lock(hashtextextended('inventory-offer:'||r.sku,0));
  end loop;
  if not exists(select 1 from public.order_items where order_id=p_order_id)
    or exists(select 1 from public.order_items i where i.order_id=p_order_id and not exists(select 1 from public.inventory_offer_components c where c.sku=i.sku))
    then raise exception 'INVENTORY_NOT_CONFIGURED'; end if;
  insert into public.inventory_holds values(p_order_id,'reserved',p_expires_at,now());
  insert into public.inventory_hold_lines(order_id,sku,quantity)
    select p_order_id,sku,sum(qty)::integer from public.order_items where order_id=p_order_id group by sku;
  insert into public.inventory_hold_components
    select p_order_id,l.sku,c.unit_key,c.quantity from public.inventory_hold_lines l join public.inventory_offer_components c using(sku) where l.order_id=p_order_id;
  for r in select c.unit_key,sum(l.quantity::bigint*c.per_item)::integer quantity from public.inventory_hold_components c join public.inventory_hold_lines l using(order_id,sku)
      where c.order_id=p_order_id group by c.unit_key order by c.unit_key loop
    select * into u from public.inventory_units where unit_key=r.unit_key for update;
    if not u.enabled or u.on_hand-u.reserved<r.quantity then raise exception 'INVENTORY_UNAVAILABLE'; end if;
    update public.inventory_units set reserved=reserved+r.quantity,revision=revision+1 where unit_key=r.unit_key;
    insert into public.inventory_movements(unit_key,order_id,kind,on_hand_delta,reserved_delta) values(r.unit_key,p_order_id,'reserve',0,r.quantity);
  end loop;
  update public.orders set inventory_state='reserved' where id=p_order_id;
end $$;
create function public.inventory_on_attempt() returns trigger language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
begin perform public.reserve_inventory_order(new.order_id,date_trunc('second',new.created_at)+interval '24 hours');return new;end $$;
create trigger inventory_on_attempt after insert on public.checkout_attempts for each row execute function public.inventory_on_attempt();
create function public.find_inventory_checkout_attempt(p_subject_hash text,p_request_key text,p_request_hash text)
returns jsonb language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare result jsonb;h public.inventory_holds;
begin
  result:=public.find_checkout_attempt(p_subject_hash,p_request_key,p_request_hash);
  if result is null then return null;end if;
  select * into h from public.inventory_holds where order_id=(result->>'order_id')::uuid;
  if not found or h.state in ('released','review') or (h.state='reserved' and h.expires_at<=clock_timestamp()) then raise exception 'CHECKOUT_RECOVERY_REQUIRED';end if;
  return result;
end $$;
create function public.finish_inventory_checkout_attempt(p_subject_hash text,p_request_key text,p_request_hash text,p_order_id uuid,p_session_id text,p_checkout_url text)
returns void language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
begin
  perform 1 from public.orders where id=p_order_id for update;
  perform public.find_inventory_checkout_attempt(p_subject_hash,p_request_key,p_request_hash);
  perform public.finish_checkout_attempt(p_subject_hash,p_request_key,p_request_hash,p_order_id,p_session_id,p_checkout_url);
end $$;

create function public.transition_inventory_hold(p_order_id uuid,p_action text) returns text language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare h public.inventory_holds;r record;delta integer;
begin
  if p_action not in ('commit','release') or p_action is null then raise exception 'INVENTORY_ACTION'; end if;
  perform 1 from public.orders where id=p_order_id for update;
  select * into h from public.inventory_holds where order_id=p_order_id for update;
  if not found then raise exception 'INVENTORY_NOT_RESERVED'; end if;
  if h.state<>'reserved' then return h.state; end if;
  for r in select c.unit_key,sum(l.quantity::bigint*c.per_item)::integer quantity from public.inventory_hold_components c join public.inventory_hold_lines l using(order_id,sku)
    where c.order_id=p_order_id group by c.unit_key order by c.unit_key loop
    perform 1 from public.inventory_units where unit_key=r.unit_key for update;
    delta:=case when p_action='commit' then -r.quantity else 0 end;
    update public.inventory_units set on_hand=on_hand+delta,reserved=reserved-r.quantity,revision=revision+1 where unit_key=r.unit_key;
    insert into public.inventory_movements(unit_key,order_id,kind,on_hand_delta,reserved_delta) values(r.unit_key,p_order_id,p_action,delta,-r.quantity);
  end loop;
  update public.inventory_holds set state=case when p_action='commit' then 'committed' else 'released' end where order_id=p_order_id returning * into h;
  update public.orders set inventory_state=h.state where id=p_order_id;
  return h.state;
end $$;

create function public.inventory_guard_lines() returns trigger language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
begin
  if exists(select 1 from public.inventory_holds where order_id=old.order_id)
    and (tg_op='DELETE' or (new.sku,new.qty,new.variant_id,new.wiper_set_id,new.order_id) is distinct from (old.sku,old.qty,old.variant_id,old.wiper_set_id,old.order_id))
    then raise exception 'INVENTORY_FROZEN_LINES'; end if;
  if tg_op='DELETE' then return old;end if;return new;
end $$;
create trigger inventory_guard_lines before update or delete on public.order_items for each row execute function public.inventory_guard_lines();
create function public.inventory_guard_new_line() returns trigger language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
begin
  if exists(select 1 from public.inventory_holds where order_id=new.order_id) and not exists(select 1 from public.order_items i where i.order_id=new.order_id and i.source_line_key=new.source_line_key and i.sku=new.sku and i.qty=new.qty and i.variant_id is not distinct from new.variant_id and i.wiper_set_id is not distinct from new.wiper_set_id)
    then raise exception 'INVENTORY_FROZEN_LINES';end if;
  return new;
end $$;
create trigger inventory_guard_new_line before insert on public.order_items for each row execute function public.inventory_guard_new_line();
create function public.inventory_guard_paid() returns trigger language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
begin
  if new.status='paid' and old.status is distinct from 'paid' and not exists(select 1 from public.inventory_holds where order_id=new.id and state='committed') then raise exception 'INVENTORY_NOT_COMMITTED';end if;
  return new;
end $$;
create trigger inventory_guard_paid before update of status on public.orders for each row execute function public.inventory_guard_paid();

-- B4 payment verification/materialisation remains unchanged. New wrapper owns stock in the same transaction.
create function public.finalise_inventory_payment(p_order_id uuid,p_session_id text,p_payment_intent_id text,p_currency text,p_amount_minor bigint,p_patch jsonb)
returns jsonb language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare o public.orders;h public.inventory_holds;number text;review boolean;
begin
  select * into o from public.orders where id=p_order_id for update;
  if not found then raise exception 'CHECKOUT_ORDER_NOT_FOUND';end if;
  if p_session_id is null or length(p_session_id) not between 1 and 255 or (o.stripe_session_id is not null and o.stripe_session_id<>p_session_id) then raise exception 'CHECKOUT_SESSION_MISMATCH';end if;
  if o.stripe_payment_intent_id is not null and o.stripe_payment_intent_id is distinct from p_payment_intent_id then raise exception 'CHECKOUT_PAYMENT_MISMATCH';end if;
  if p_currency is null or lower(p_currency)<>lower(o.currency) or p_amount_minor is null or p_amount_minor<>round(o.subtotal*100)::bigint
    or p_patch#>>'{stripe,payment_status}' is distinct from 'paid' then raise exception 'CHECKOUT_AMOUNT_MISMATCH';end if;
  if o.status='refunded' then raise exception 'CHECKOUT_STATE_CONFLICT';end if;
  select * into h from public.inventory_holds where order_id=p_order_id for update;
  if not found then
    if o.status='paid' then
      number:=public.finalise_checkout_payment(p_order_id,p_session_id,p_payment_intent_id,p_currency,p_amount_minor,p_patch);
      return jsonb_build_object('order_number',number,'inventory_state','legacy');
    end if;
    raise exception 'INVENTORY_NOT_RESERVED';
  end if;
  if h.state='reserved' and h.expires_at<=clock_timestamp() then perform public.transition_inventory_hold(p_order_id,'release');h.state:='released';end if;
  review:=h.state in ('released','review');
  if review then
    insert into public.inventory_payment_reviews(order_id,session_id,payment_intent_id,currency,amount_minor,payment_patch,reason)
      values(p_order_id,p_session_id,p_payment_intent_id,lower(p_currency),p_amount_minor,p_patch,'paid_after_stock_release') on conflict(order_id) do nothing;
    update public.inventory_holds set state='review' where order_id=p_order_id;
    update public.orders set inventory_state='review',stripe_session_id=p_session_id,stripe_payment_intent_id=p_payment_intent_id,updated_at=now() where id=p_order_id;
    return jsonb_build_object('order_number',o.order_number,'inventory_state','review');
  end if;
  if o.status in ('failed','cancelled') then raise exception 'CHECKOUT_STATE_CONFLICT';end if;
  perform public.transition_inventory_hold(p_order_id,'commit');
  number:=public.finalise_checkout_payment(p_order_id,p_session_id,p_payment_intent_id,p_currency,p_amount_minor,p_patch);
  return jsonb_build_object('order_number',number,'inventory_state','committed');
end $$;

create function public.close_inventory_checkout(p_order_id uuid,p_session_id text,p_payment_intent_id text,p_reason text) returns void language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare o public.orders;
begin
  if p_reason not in ('expired','failed','cancelled') or p_reason is null then raise exception 'INVENTORY_ACTION';end if;
  select * into o from public.orders where id=p_order_id for update;
  if not found then raise exception 'INVENTORY_ORDER_STATE';end if;
  if (p_session_id is null and p_payment_intent_id is null) or (p_session_id is null and o.stripe_payment_intent_id is distinct from p_payment_intent_id) or (p_session_id is not null and o.stripe_session_id is distinct from p_session_id)
    or (p_payment_intent_id is not null and o.stripe_payment_intent_id is not null and o.stripe_payment_intent_id<>p_payment_intent_id) then raise exception 'CHECKOUT_SESSION_MISMATCH';end if;
  if o.status<>'pending' or o.inventory_state='review' then return;end if;
  perform public.transition_inventory_hold(p_order_id,'release');
  update public.orders set status=case when p_reason='failed' then 'failed' when p_reason='cancelled' then 'cancelled' else status end,
    items_snapshot=items_snapshot||jsonb_build_object('checkout_state','checkout_'||p_reason),updated_at=now() where id=p_order_id;
end $$;

create function public.expire_inventory_holds(p_limit integer default 100) returns integer language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare r record;n integer:=0;
begin
  if p_limit is null or p_limit not between 1 and 100 then raise exception 'INVENTORY_LIMIT';end if;
  for r in select o.id from public.orders o join public.inventory_holds h on h.order_id=o.id
    where h.state='reserved' and h.expires_at<=clock_timestamp() and o.status='pending'
    order by h.expires_at,o.id limit p_limit for update of o skip locked loop
    perform public.transition_inventory_hold(r.id,'release');n:=n+1;
  end loop;return n;
end $$;

create function public.adjust_inventory_unit(p_unit_key text,p_on_hand integer,p_revision bigint,p_reference text,p_actor uuid) returns jsonb language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare u public.inventory_units;cmd public.inventory_commands;payload jsonb;result jsonb;previous integer;
begin
  if p_actor is null or p_reference is null or length(p_reference) not between 1 and 120 or p_on_hand is null or p_on_hand<0 then raise exception 'INVENTORY_INPUT';end if;
  payload:=jsonb_build_array('adjust',p_unit_key,p_on_hand,p_revision,p_actor);
  perform pg_advisory_xact_lock(hashtextextended('inventory-command:'||p_reference,0));
  select * into cmd from public.inventory_commands where reference=p_reference;
  if found then if cmd.payload<>payload then raise exception 'INVENTORY_CONFLICT';end if;return cmd.result;end if;
  select * into u from public.inventory_units where unit_key=p_unit_key for update;
  if not found or p_revision is null or u.revision<>p_revision then raise exception 'INVENTORY_STALE';end if;
  if p_on_hand<u.reserved then raise exception 'INVENTORY_BELOW_RESERVED';end if;
  previous:=u.on_hand;
  update public.inventory_units set on_hand=p_on_hand,enabled=true,revision=revision+1 where unit_key=p_unit_key returning * into u;
  insert into public.inventory_movements(unit_key,kind,on_hand_delta,reserved_delta,reference) values(p_unit_key,'adjust',p_on_hand-previous,0,p_reference);
  result:=jsonb_build_object('revision',u.revision,'on_hand',u.on_hand,'reserved',u.reserved,'available',u.on_hand-u.reserved);
  insert into public.inventory_commands values(p_reference,payload,result);return result;
end $$;

create function public.record_inventory_refund(p_order_id uuid,p_refund_id text,p_intent text,p_currency text,p_amount_minor bigint) returns void language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare o public.orders;r public.inventory_refunds;total bigint;
begin
  select * into o from public.orders where id=p_order_id for update;
  if not found or o.stripe_payment_intent_id is null or o.stripe_payment_intent_id is distinct from p_intent
    or p_currency is null or lower(p_currency)<>lower(o.currency) or p_amount_minor is null or p_amount_minor<=0
    or p_refund_id is null or length(p_refund_id) not between 1 and 255 then raise exception 'INVENTORY_REFUND_INPUT';end if;
  select * into r from public.inventory_refunds where refund_id=p_refund_id;
  if found then
    if r.order_id<>p_order_id or r.amount_minor<>p_amount_minor or r.currency<>lower(p_currency) then raise exception 'INVENTORY_CONFLICT';end if;
    return;
  end if;
  if o.status not in ('paid','refunded') and o.inventory_state is distinct from 'review' then raise exception 'INVENTORY_REFUND_STATE';end if;
  select coalesce(sum(amount_minor),0)+p_amount_minor into total from public.inventory_refunds where order_id=p_order_id;
  if total>round(o.subtotal*100)::bigint then raise exception 'INVENTORY_REFUND_AMOUNT';end if;
  insert into public.inventory_refunds(refund_id,order_id,amount_minor,currency) values(p_refund_id,p_order_id,p_amount_minor,lower(p_currency));
  if total=round(o.subtotal*100)::bigint then
    update public.orders set status='refunded',updated_at=now() where id=p_order_id;
    update public.inventory_payment_reviews set resolution='refunded',resolved_at=now() where order_id=p_order_id and resolution is null;
  end if;
end $$;

create function public.fulfil_inventory_review(p_order_id uuid,p_actor uuid) returns void language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare v public.inventory_payment_reviews;r record;u public.inventory_units;
begin
  if p_actor is null then raise exception 'INVENTORY_INPUT';end if;
  perform 1 from public.orders where id=p_order_id for update;
  select * into v from public.inventory_payment_reviews where order_id=p_order_id for update;
  if not found or v.resolution='refunded' or exists(select 1 from public.inventory_refunds where order_id=p_order_id) then raise exception 'INVENTORY_REVIEW_STATE';end if;
  if v.resolution='fulfilled' then return;end if;
  for r in select c.unit_key,sum(l.quantity::bigint*c.per_item)::integer quantity from public.inventory_hold_components c join public.inventory_hold_lines l using(order_id,sku)
    where c.order_id=p_order_id group by c.unit_key order by c.unit_key loop
    select * into u from public.inventory_units where unit_key=r.unit_key for update;
    if not u.enabled or u.on_hand-u.reserved<r.quantity then raise exception 'INVENTORY_UNAVAILABLE';end if;
    update public.inventory_units set on_hand=on_hand-r.quantity,revision=revision+1 where unit_key=r.unit_key;
    insert into public.inventory_movements(unit_key,order_id,kind,on_hand_delta,reserved_delta,reference) values(r.unit_key,p_order_id,'review_fulfil',-r.quantity,0,p_actor::text);
  end loop;
  update public.inventory_holds set state='committed' where order_id=p_order_id;
  update public.orders set status='pending',inventory_state='committed' where id=p_order_id;
  perform public.finalise_checkout_payment(p_order_id,v.session_id,v.payment_intent_id,v.currency,v.amount_minor,v.payment_patch);
  update public.inventory_payment_reviews set resolution='fulfilled',resolved_at=now() where order_id=p_order_id;
end $$;

create function public.receive_inventory_return(p_order_id uuid,p_sku text,p_quantity integer,p_restockable boolean,p_reference text,p_actor uuid) returns void language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare l public.inventory_hold_lines;cmd public.inventory_commands;payload jsonb;r record;
begin
  if p_actor is null or p_quantity is null or p_quantity<=0 or p_restockable is null or p_reference is null or length(p_reference) not between 1 and 120 then raise exception 'INVENTORY_INPUT';end if;
  payload:=jsonb_build_array('receive',p_order_id,p_sku,p_quantity,p_restockable,p_actor);
  perform pg_advisory_xact_lock(hashtextextended('inventory-command:'||p_reference,0));
  select * into cmd from public.inventory_commands where reference=p_reference;
  if found then if cmd.payload<>payload then raise exception 'INVENTORY_CONFLICT';end if;return;end if;
  perform 1 from public.orders where id=p_order_id for update;
  if not exists(select 1 from public.inventory_holds where order_id=p_order_id and state='committed') then raise exception 'INVENTORY_RETURN_STATE';end if;
  select * into l from public.inventory_hold_lines where order_id=p_order_id and sku=p_sku for update;
  if not found or l.received+p_quantity>l.quantity then raise exception 'INVENTORY_RETURN_QUANTITY';end if;
  if p_restockable then
    for r in select unit_key,per_item*p_quantity quantity from public.inventory_hold_components where order_id=p_order_id and sku=p_sku order by unit_key loop
      perform 1 from public.inventory_units where unit_key=r.unit_key for update;
      update public.inventory_units set on_hand=on_hand+r.quantity,revision=revision+1 where unit_key=r.unit_key;
      insert into public.inventory_movements(unit_key,order_id,kind,on_hand_delta,reserved_delta,reference) values(r.unit_key,p_order_id,'receive',r.quantity,0,p_reference);
    end loop;
  end if;
  update public.inventory_hold_lines set received=received+p_quantity where order_id=p_order_id and sku=p_sku;
  insert into public.inventory_commands values(p_reference,payload,'{}');
end $$;

create function public.inventory_availability(p_skus text[]) returns jsonb language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare result jsonb;
begin
  if p_skus is null or cardinality(p_skus)>500 then raise exception 'INVENTORY_LIMIT';end if;
  select coalesce(jsonb_object_agg(sku,quantity),'{}') into result from (
    select s.sku,coalesce(min(case when u.enabled then (u.on_hand-u.reserved)/c.quantity else 0 end),0) quantity
    from (select distinct unnest(p_skus) sku) s left join public.inventory_offer_components c on c.sku=s.sku
    left join public.inventory_units u using(unit_key) group by s.sku
  ) values_by_sku;
  return result;
end $$;

create function public.record_inventory_refund_by_intent(p_refund_id text,p_intent text,p_currency text,p_amount_minor bigint) returns void language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare order_id uuid;
begin
  select id into order_id from public.orders where stripe_payment_intent_id=p_intent;
  if not found then raise exception 'INVENTORY_REFUND_ORDER';end if;
  perform public.record_inventory_refund(order_id,p_refund_id,p_intent,p_currency,p_amount_minor);
end $$;

create function public.update_inventory_variant(p_variant_id uuid,p_on_hand integer,p_revision bigint,p_reference text,p_actor uuid,p_price numeric,p_active boolean) returns void language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
begin
  if p_price is null or p_price<0 or p_active is null then raise exception 'INVENTORY_INPUT';end if;
  perform public.adjust_inventory_unit('variant:'||p_variant_id,p_on_hand,p_revision,p_reference,p_actor);
  update public.product_variants set price=p_price,active=p_active,updated_at=now() where id=p_variant_id;
end $$;

create function public.create_inventory_unit(p_unit_key text,p_label text,p_on_hand integer,p_actor uuid) returns void language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
begin
  if p_actor is null or p_unit_key is null or p_unit_key !~ '^warehouse:[A-Za-z0-9:_-]{1,120}$' or p_label is null or length(p_label) not between 1 and 160 or p_on_hand is null or p_on_hand<0 then raise exception 'INVENTORY_INPUT';end if;
  insert into public.inventory_units(unit_key,label,on_hand) values(p_unit_key,p_label,p_on_hand);
  insert into public.inventory_movements(unit_key,kind,on_hand_delta,reserved_delta,reference) values(p_unit_key,'adjust',p_on_hand,0,p_actor::text);
end $$;
create function public.configure_inventory_offer(p_sku text,p_components jsonb,p_actor uuid) returns void language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare r record;required jsonb;
begin
  if p_actor is null or jsonb_typeof(p_components) is distinct from 'array' or jsonb_array_length(p_components) not between 1 and 8 then raise exception 'INVENTORY_INPUT';end if;
  if not exists(select 1 from public.wiper_sets where 'WPFP'||lpad(least(driver_length_in,passenger_length_in)::integer::text,2,'0')||lpad(greatest(driver_length_in,passenger_length_in)::integer::text,2,'0')=p_sku and set_type='front_pair')
    and not exists(select 1 from public.wiper_rear_addons where 'WPR'||rear_length_in::integer::text=p_sku) then raise exception 'INVENTORY_OFFER';end if;
  perform pg_advisory_xact_lock(hashtextextended('inventory-offer:'||p_sku,0));
  if exists(select 1 from jsonb_to_recordset(p_components) x(unit_key text,quantity integer) where x.quantity is null or x.quantity not between 1 and 100 or x.unit_key is null) then raise exception 'INVENTORY_COMPONENT';end if;
  if p_sku ~ '^WPFP[0-9]{4}$' then
    select jsonb_object_agg(unit_key,quantity) into required from (select 'warehouse:front-blade-'||length::text unit_key,count(*) quantity from unnest(array[substring(p_sku,5,2)::integer,substring(p_sku,7,2)::integer]) length group by length)c;
  else required:=jsonb_build_object('warehouse:rear-blade-'||substring(p_sku,4)::integer::text,1);end if;
  if exists(select 1 from jsonb_each_text(required) required_ref where (select coalesce(sum(x.quantity),0) from jsonb_to_recordset(p_components) x(unit_key text,quantity integer) where x.unit_key=required_ref.key)<>required_ref.value::integer)
    or exists(select 1 from jsonb_to_recordset(p_components) x(unit_key text,quantity integer) where not required ? x.unit_key and x.unit_key not like 'warehouse:connector:%') then raise exception 'INVENTORY_BLADE_POLICY';end if;
  for r in select x.unit_key,sum(x.quantity)::integer quantity from jsonb_to_recordset(p_components) x(unit_key text,quantity integer) group by x.unit_key order by x.unit_key loop
    if r.quantity is null or r.quantity not between 1 and 100 or not exists(select 1 from public.inventory_units where unit_key=r.unit_key and enabled) then raise exception 'INVENTORY_COMPONENT';end if;
  end loop;
  delete from public.inventory_offer_components where sku=p_sku;
  insert into public.inventory_offer_components select p_sku,x.unit_key,sum(x.quantity)::integer from jsonb_to_recordset(p_components) x(unit_key text,quantity integer) group by x.unit_key;
end $$;

create function public.inventory_seed_wipers() returns void language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
begin
  insert into public.inventory_units(unit_key,label,on_hand,enabled)
    select 'warehouse:front-blade-'||n,'Front blade '||n||' inch',0,false from unnest(array[12,13,14,15,16,17,18,19,20,21,22,23,24,26,27,28,30]) n on conflict(unit_key) do nothing;
  insert into public.inventory_units(unit_key,label,on_hand,enabled)
    select 'warehouse:rear-blade-'||n,'Rear blade '||n||' inch',0,false from unnest(array[8,10,11,12,13,14,15,16]) n on conflict(unit_key) do nothing;
  insert into public.inventory_offer_components(sku,unit_key,quantity)
    select sku,'warehouse:front-blade-'||n,count(*)::integer from (
      select distinct 'WPFP'||lpad(least(driver_length_in,passenger_length_in)::integer::text,2,'0')||lpad(greatest(driver_length_in,passenger_length_in)::integer::text,2,'0') sku,driver_length_in::integer d,passenger_length_in::integer p
      from public.wiper_sets where set_type='front_pair' and driver_length_in=any(array[12,13,14,15,16,17,18,19,20,21,22,23,24,26,27,28,30]) and passenger_length_in=any(array[12,13,14,15,16,17,18,19,20,21,22,23,24,26,27,28,30])
    ) sets cross join lateral unnest(array[d,p]) n group by sku,n on conflict(sku,unit_key) do update set quantity=excluded.quantity;
  insert into public.inventory_offer_components(sku,unit_key,quantity)
    select distinct 'WPR'||rear_length_in::integer,'warehouse:rear-blade-'||rear_length_in::integer,1 from public.wiper_rear_addons where rear_length_in=any(array[8,10,11,12,13,14,15,16]) on conflict(sku,unit_key) do update set quantity=excluded.quantity;
end $$;
select public.inventory_seed_wipers();

-- Deny browser roles, including column grants inherited from defaults. Service access only.
do $$ declare name text;r record;begin
  foreach name in array array['inventory_units','inventory_offer_components','inventory_holds','inventory_hold_lines','inventory_hold_components','inventory_movements','inventory_commands','inventory_payment_reviews','inventory_refunds'] loop
    execute format('alter table public.%I enable row level security',name);
    execute format('revoke all on table public.%I from public,anon,authenticated',name);
    execute format('grant select,insert,update,delete on table public.%I to service_role',name);
  end loop;
  for r in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and (p.proname like 'inventory_%' or p.proname in ('find_inventory_checkout_attempt','finish_inventory_checkout_attempt','reserve_inventory_order','transition_inventory_hold','finalise_inventory_payment','close_inventory_checkout','expire_inventory_holds','adjust_inventory_unit','receive_inventory_return','record_inventory_refund','record_inventory_refund_by_intent','fulfil_inventory_review','update_inventory_variant','create_inventory_unit','configure_inventory_offer')) loop
    execute format('revoke all on function %s from public,anon,authenticated',r.signature);
    execute format('grant execute on function %s to service_role',r.signature);
  end loop;
end $$;
commit;
