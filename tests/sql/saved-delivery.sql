begin;
create function pg_temp.check(condition boolean, message text) returns void language plpgsql as $$
begin if condition is distinct from true then raise exception '%',message; end if; end; $$;
truncate public.orders,public.checkout_followup_deliveries,public.checkout_attempts;
insert into public.orders(id,created_at,email,stripe_session_id,status,inventory_state,shipping_address,items_snapshot)
values('00000000-0000-4000-8000-000000000010',now()-interval '31 minutes','delivery@example.invalid','cs_live_delivery',
  'pending','reserved','{"recipientName":"Sample Customer","phone":"021 000 0000","line1":"12 Example Street","city":"Auckland","postcode":"0000","country":"NZ"}',
  '{"items":[{"qty":1,"line_total":69}],"pricing":{"grandTotalMinor":6900}}');
insert into public.checkout_attempts(order_id,payment_json)
select id,jsonb_build_object('shippingAddress',shipping_address,'pricing',jsonb_build_object('grandTotalMinor',6900))::text from public.orders;
select public.claim_checkout_followup('00000000-0000-4000-8000-000000000010','30m');
update public.checkout_followup_deliveries set checkout_link_hash=repeat('a',64),checkout_link_expires_at=now()+interval '1 hour';
create temporary table edited_address(address jsonb);
insert into edited_address values('{"recipientName":"New Recipient","phone":"021 123 4567","line1":"34 New Street","city":"Auckland","postcode":"1010","country":"NZ","deliveryNotes":"Side door"}');

set local role service_role;
select public.save_saved_checkout_delivery(repeat('a',64),'00000000-0000-4000-8000-000000000010',0,
  '{"recipientName":"New Recipient","phone":"021 123 4567","line1":"34 New Street","city":"Auckland","postcode":"1010","country":"NZ","deliveryNotes":"Side door"}');
reset role;
select pg_temp.check((select shipping_address=(select address from edited_address) and saved_delivery_revision=1
  and items_snapshot->'shipping_address'=shipping_address and items_snapshot->'pricing'->>'grandTotalMinor'='6900'
  and stripe_session_id='cs_live_delivery' and inventory_state='reserved' from public.orders), 'Delivery, snapshot and revision saved without changing payment or inventory');
select pg_temp.check((select payment_json::jsonb->'shippingAddress'=(select address from edited_address)
  and payment_json::jsonb->'billingAddress'->>'line1'='12 Example Street'
  and payment_json::jsonb->'pricing'->>'grandTotalMinor'='6900'
  and payment_json::jsonb->>'hasDifferentShippingAddress'='true' from public.checkout_attempts), 'Frozen resume shipping updates while original billing and price remain');
select pg_temp.check(public.save_saved_checkout_delivery(repeat('a',64),'00000000-0000-4000-8000-000000000010',0,
  (select address from edited_address))='conflict', 'Old versions cannot overwrite delivery');
select pg_temp.check(public.save_saved_checkout_delivery(repeat('b',64),'00000000-0000-4000-8000-000000000010',1,
  (select address from edited_address))='unavailable', 'Unknown tokens cannot save delivery');
update public.orders set status='paid';
select pg_temp.check(public.save_saved_checkout_delivery(repeat('a',64),'00000000-0000-4000-8000-000000000010',1,
  (select address from edited_address))='unavailable', 'Paid orders cannot be edited');
update public.orders set status='pending';
update public.checkout_followup_deliveries set checkout_link_expires_at=now()-interval '1 second';
select pg_temp.check(public.save_saved_checkout_delivery(repeat('a',64),'00000000-0000-4000-8000-000000000010',1,
  (select address from edited_address))='unavailable', 'Expired links cannot save delivery');
update public.checkout_followup_deliveries set checkout_link_expires_at=now()+interval '1 hour';

do $$ begin
  begin
    perform public.save_saved_checkout_delivery(repeat('a',64),'00000000-0000-4000-8000-000000000010',1,
      (select address||'{"country":"AU"}'::jsonb from edited_address));
    raise exception 'Expected validation failure';
  exception when others then if sqlerrm<>'SAVED_DELIVERY_INVALID' then raise; end if; end;
end; $$;
delete from public.checkout_attempts;
do $$ begin
  begin
    perform public.save_saved_checkout_delivery(repeat('a',64),'00000000-0000-4000-8000-000000000010',1,
      (select address||'{"line1":"Must roll back"}'::jsonb from edited_address));
    raise exception 'Expected rollback';
  exception when others then if sqlerrm<>'SAVED_CHECKOUT_UNAVAILABLE' then raise; end if; end;
  perform pg_temp.check((select saved_delivery_revision=1 and shipping_address->>'line1'='34 New Street' from public.orders), 'Missing recovery draft rolls back the complete edit');
end; $$;
select pg_temp.check(not has_function_privilege('anon','public.save_saved_checkout_delivery(text,uuid,integer,jsonb)','execute'), 'Anonymous editing denied');
select pg_temp.check(not has_function_privilege('authenticated','public.save_saved_checkout_delivery(text,uuid,integer,jsonb)','execute'), 'Authenticated users cannot bypass link ownership');
select 'SAVED_DELIVERY_SQL_PASSED';
rollback;
