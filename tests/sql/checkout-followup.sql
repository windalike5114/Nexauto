begin;

create function pg_temp.check(condition boolean, message text) returns void
language plpgsql as $$ begin
  if condition is distinct from true then raise exception '%', message; end if;
end; $$;

select pg_temp.check((select reminder_stage = 'legacy' and unsubscribe_token = '00000000-0000-4000-8000-000000000002'
  from public.checkout_followup_deliveries where email = 'legacy@example.invalid'), 'Legacy deliveries and links survive migration');
truncate public.checkout_followup_deliveries;

create function pg_temp.seed(age interval, recipient text default 'synthetic@example.invalid') returns uuid
language sql as $$
  insert into public.orders (created_at, email, stripe_session_id, status, inventory_state, items_snapshot)
  values (now()-age, recipient, 'cs_live_synthetic', 'pending', 'reserved', '{"items":[]}') returning id;
$$;

create function pg_temp.stage(age interval) returns text
language plpgsql as $$
declare target uuid; stage text;
begin
  target := pg_temp.seed(age);
  select c.reminder_stage into stage from public.checkout_followup_candidates(target) c;
  delete from public.orders where id = target;
  return coalesce(stage, 'none');
end; $$;

select pg_temp.check(pg_temp.stage(interval '29 minutes 59 seconds') = 'none', 'No reminder before 30 minutes');
select pg_temp.check(pg_temp.stage(interval '30 minutes') = '30m', 'First reminder at 30 minutes');
select pg_temp.check(pg_temp.stage(interval '59 minutes 59 seconds') = '30m', 'First window ends at one hour');
select pg_temp.check(pg_temp.stage(interval '60 minutes') = '1h', 'Second reminder at one hour');
select pg_temp.check(pg_temp.stage(interval '89 minutes 59 seconds') = '1h', 'Second window supports delayed polls');
select pg_temp.check(pg_temp.stage(interval '90 minutes') = 'none', 'No stale reminders after window');
select pg_temp.check(pg_temp.stage(interval '24 hours') = 'none', 'Old daily reminders are removed');

do $$
declare target uuid; token uuid;
begin
  target := pg_temp.seed(interval '30 minutes');
  perform pg_temp.check((select count(*) = 0 from public.claim_checkout_followup(target, '1h')), 'Cannot claim a stage early');
  select unsubscribe_token into token from public.claim_checkout_followup(target, '30m');
  perform pg_temp.check(token is not null, 'First stage claims successfully');
  perform pg_temp.check((select count(*) = 0 from public.claim_checkout_followup(target, '30m')), 'First stage cannot repeat');
  update public.orders set created_at = now()-interval '1 hour' where id = target;
  perform pg_temp.check((select count(*) = 0 from public.claim_checkout_followup(target, '1h')), 'No back-to-back reminders');
  update public.checkout_followup_deliveries set claimed_at=now()-interval '24 minutes 59 seconds' where order_id=target;
  perform pg_temp.check((select count(*) = 0 from public.claim_checkout_followup(target, '1h')), 'Minimum reminder spacing is enforced');
  update public.checkout_followup_deliveries set claimed_at=now()-interval '25 minutes' where order_id=target;
  perform pg_temp.check((select count(*) = 1 from public.claim_checkout_followup(target, '1h')), 'First stage does not block second');
  perform pg_temp.check((select count(*) = 0 from public.claim_checkout_followup(target, '1h')), 'Second stage cannot repeat');
  update public.checkout_followup_deliveries set unsubscribed_at = now() where unsubscribe_token = token;
  perform pg_temp.check(public.checkout_followup_delivery_blocked(target, 'synthetic@example.invalid', null, '1h'), 'Earlier link unsubscribes all stages');
end; $$;
truncate public.orders, public.checkout_followup_deliveries;

do $$
declare target uuid; other_order uuid;
begin
  target := pg_temp.seed(interval '1 hour');
  insert into public.checkout_followup_deliveries (order_id,email,reminder_stage,unsubscribed_at)
    values (gen_random_uuid(),'synthetic@example.invalid','legacy',now());
  perform pg_temp.check((select count(*) = 0 from public.checkout_followup_candidates(target)), 'Legacy unsubscribe remains effective');
  truncate public.checkout_followup_deliveries;
  insert into public.checkout_followup_deliveries (order_id,email,reminder_stage) values (target,'synthetic@example.invalid','legacy');
  perform pg_temp.check((select count(*) = 0 from public.checkout_followup_candidates(target)), 'Previously emailed orders are not replayed');
  truncate public.checkout_followup_deliveries;
  other_order := pg_temp.seed(interval '30 minutes');
  perform public.claim_checkout_followup(other_order, '30m');
  perform pg_temp.check((select count(*) = 0 from public.checkout_followup_candidates(target)), 'Other orders retain recipient cooldown');
end; $$;
truncate public.orders, public.checkout_followup_deliveries;

do $$
declare target uuid;
begin
  target := pg_temp.seed(interval '1 hour');
  update public.orders set status='paid' where id=target;
  perform pg_temp.check((select count(*) = 0 from public.claim_checkout_followup(target, '1h')), 'Paid orders cannot be claimed');
  update public.orders set status='pending', inventory_state='review' where id=target;
  perform pg_temp.check((select count(*) = 0 from public.checkout_followup_candidates(target)), 'Review orders are suppressed');
  update public.orders set inventory_state='released', items_snapshot='{"checkout_state":"checkout_failed"}' where id=target;
  perform pg_temp.check((select count(*) = 0 from public.checkout_followup_candidates(target)), 'Failed checkouts are suppressed');
  update public.orders set items_snapshot='{"checkout_state":"checkout_expired"}' where id=target;
  perform pg_temp.check((select count(*) = 1 from public.checkout_followup_candidates(target)), 'Expired unpaid checkouts remain eligible');
  insert into public.stripe_webhook_events (related_order_id,event_type) values (target,'checkout.session.completed');
  perform pg_temp.check((select count(*) = 0 from public.checkout_followup_candidates(target)), 'Completed payment event suppresses reminders');
  truncate public.stripe_webhook_events;
  perform pg_temp.seed(interval '10 minutes');
  update public.orders set status='paid' where id<>target;
  perform pg_temp.check((select count(*) = 0 from public.checkout_followup_candidates(target)), 'Newer paid checkout suppresses reminders');
end; $$;
truncate public.orders, public.checkout_followup_deliveries;

do $$
declare target uuid;
begin
  target := pg_temp.seed(interval '30 minutes');
  update public.orders set customer_profile_id='00000000-0000-4000-8000-000000000003' where id=target;
  insert into public.checkout_followup_deliveries (order_id,email,customer_profile_id,unsubscribed_at)
    values (gen_random_uuid(),'different@example.invalid','00000000-0000-4000-8000-000000000003',now());
  perform pg_temp.check((select count(*) = 0 from public.checkout_followup_candidates(target)), 'Profile unsubscribe survives email changes');
end; $$;

select pg_temp.check(not has_function_privilege('anon', 'public.checkout_followup_candidates(uuid)', 'execute'), 'Anonymous candidate query denied');
select pg_temp.check(not has_function_privilege('authenticated', 'public.claim_checkout_followup(uuid,text)', 'execute'), 'Authenticated claims denied');
select pg_temp.check(has_function_privilege('service_role', 'public.claim_checkout_followup(uuid,text)', 'execute'), 'Worker claims permitted');
select pg_temp.check(to_regprocedure('public.claim_checkout_followup(uuid)') is null, 'Old claim entry point removed');
select pg_temp.check(not has_table_privilege('anon', 'public.checkout_followup_deliveries', 'select'), 'Anonymous callers cannot read saved checkout hashes');
do $$
declare target uuid;
begin
  truncate public.orders, public.checkout_followup_deliveries;
  target := pg_temp.seed(interval '30 minutes');
  perform public.claim_checkout_followup(target, '30m');
  update public.checkout_followup_deliveries set checkout_link_hash=repeat('a',64), checkout_link_expires_at=now()+interval '1 hour' where order_id=target;
  perform pg_temp.check((select count(*)=1 from public.checkout_followup_deliveries
    where checkout_link_hash=repeat('a',64) and checkout_link_expires_at>now()), 'Valid saved checkout hash lookup');
  perform pg_temp.check((select count(*)=1 from public.saved_checkout_details(repeat('a',64),now())), 'Scoped lookup restores only the bound pending order');
  update public.orders set email='different@example.invalid' where id=target;
  perform pg_temp.check((select count(*)=0 from public.saved_checkout_details(repeat('a',64),now())), 'Recipient changes revoke the old link');
  update public.orders set email='synthetic@example.invalid' where id=target;
  perform pg_temp.seed(interval '1 minute');
  update public.orders set status='paid' where id<>target;
  perform pg_temp.check((select count(*)=0 from public.saved_checkout_details(repeat('a',64),now())), 'Newer paid orders block returning to an older unpaid order');
  delete from public.orders where id<>target;
  update public.checkout_followup_deliveries set checkout_link_expires_at=now()-interval '1 second' where order_id=target;
  perform pg_temp.check((select count(*)=0 from public.checkout_followup_deliveries
    where checkout_link_hash=repeat('a',64) and checkout_link_expires_at>now()), 'Expired saved checkout hashes do not resolve');
  perform pg_temp.check((select count(*)=0 from public.saved_checkout_details(repeat('a',64),now())), 'Expired links cannot restore personal details');
end; $$;
select pg_temp.check(not has_function_privilege('anon','public.saved_checkout_details(text,timestamptz)','execute'), 'Public callers cannot query saved order details');
select 'CHECKOUT_FOLLOWUP_SQL_PASSED';
rollback;
