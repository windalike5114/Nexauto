import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const bin = path.resolve('outputs/b3-security-20261028/runtime/pgsql/bin');
const root = path.resolve('outputs/checkout-followup-20261129');
fs.mkdirSync(root, { recursive: true });
const work = fs.mkdtempSync(path.join(root, 'postgres-'));
const data = path.join(work, 'data');
const args = ['-X', '-q', '-h', '127.0.0.1', '-p', '55439', '-U', 'postgres', '-d', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1'];
const migration = 'supabase/migrations/20261129094755_checkout_followup_payment_reminders.sql';

function command(name, parameters, input) {
  const result = spawnSync(path.join(bin, `${name}.exe`), parameters,
    { input, encoding: 'utf8', windowsHide: true, timeout: 30000, stdio: name === 'pg_ctl' ? 'ignore' : 'pipe' });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  return (result.stdout ?? '').trim();
}

const sql = query => command('psql', args, query);
const file = name => fs.readFileSync(name, 'utf8');

function concurrentQuery(query) {
  return new Promise((resolve, reject) => {
    const child = spawn(path.join(bin, 'psql.exe'), args, { windowsHide: true });
    let output = '', error = '';
    child.stdout.on('data', chunk => output += chunk);
    child.stderr.on('data', chunk => error += chunk);
    child.on('error', reject);
    child.on('exit', code => code === 0 ? resolve(output.trim()) : reject(new Error(error)));
    child.stdin.end(query);
  });
}

const concurrentClaim = (orderId, stage) => concurrentQuery(`set role service_role; select count(*) from public.claim_checkout_followup('${orderId}', '${stage}');`).then(Number);

async function checkDeliveryConcurrency() {
  sql('truncate public.orders,public.checkout_followup_deliveries,public.checkout_attempts;');
  const order = sql(`insert into public.orders(created_at,email,stripe_session_id,status,inventory_state,items_snapshot,shipping_address)
    values(now()-interval '31 minutes','edit@example.invalid','cs_live_edit','pending','reserved','{}','{}') returning id;`);
  sql(`insert into public.checkout_attempts(order_id,payment_json) values('${order}','{"shippingAddress":{}}');
    select public.claim_checkout_followup('${order}','30m');
    update public.checkout_followup_deliveries set checkout_link_hash=repeat('a',64),checkout_link_expires_at=now()+interval '1 hour';`);
  const address = JSON.stringify({recipientName:'Sample Customer',phone:'021 000 0000',line1:'34 New Street',city:'Auckland',postcode:'1010',country:'NZ'});
  const results = await Promise.all(Array.from({length:8}, () => concurrentQuery(`set role service_role;
    select public.save_saved_checkout_delivery(repeat('a',64),'${order}',0,'${address}'::jsonb);`)));
  assert.equal(results.filter(result => result === 'saved').length, 1);
  assert.equal(results.filter(result => result === 'conflict').length, 7);
  assert.equal(sql(`select saved_delivery_revision from public.orders where id='${order}';`), '1');
}

async function checkConcurrency() {
  const order = sql(`insert into public.orders (created_at,email,stripe_session_id,status,inventory_state,items_snapshot)
    values (now()-interval '31 minutes','concurrent@example.invalid','cs_live_concurrent','pending','reserved','{}') returning id;`);
  const first = await Promise.all(Array.from({ length: 8 }, () => concurrentClaim(order, '30m')));
  assert.equal(first.reduce((sum, count) => sum + count, 0), 1);
  sql(`update public.orders set created_at=now()-interval '61 minutes' where id='${order}';
    update public.checkout_followup_deliveries set claimed_at=now()-interval '31 minutes' where order_id='${order}';`);
  const second = await Promise.all(Array.from({ length: 8 }, () => concurrentClaim(order, '1h')));
  assert.equal(second.reduce((sum, count) => sum + count, 0), 1);
  assert.equal(sql(`select count(*) from public.checkout_followup_deliveries where order_id='${order}';`), '2');
  sql(`truncate public.orders, public.checkout_followup_deliveries;`);
  const orders = sql(`insert into public.orders (created_at,email,stripe_session_id,status,inventory_state,items_snapshot)
    select now()-interval '31 minutes','same@example.invalid','cs_live_'||n,'pending','reserved','{}'::jsonb
    from generate_series(1,8) n returning id;`).split(/\r?\n/);
  const competing = await Promise.all(orders.map(id => concurrentClaim(id, '30m')));
  assert.equal(competing.reduce((sum, count) => sum + count, 0), 1);
}

command('initdb', ['-D', data, '-U', 'postgres', '-A', 'trust', '--no-locale', '-E', 'UTF8']);
command('pg_ctl', ['-D', data, '-l', path.join(work, 'server.log'), '-o', '-h 127.0.0.1 -p 55439', '-w', 'start']);
try {
  sql(`create role anon; create role authenticated; create role service_role bypassrls;
    create table public.orders (id uuid primary key default gen_random_uuid(), created_at timestamptz,
      email text, customer_profile_id uuid, stripe_session_id text, stripe_payment_intent_id text,
      status text, inventory_state text, items_snapshot jsonb, shipping_address jsonb, updated_at timestamptz);
    create table public.checkout_attempts (order_id uuid primary key, payment_json text);
    alter table public.checkout_attempts enable row level security;
    grant select,update on public.checkout_attempts to service_role;
    create table public.stripe_webhook_events (stripe_session_id text, related_order_id uuid,
      event_type text, status text, processed_at timestamptz);
    grant select, update on public.orders to service_role;
    grant select on public.stripe_webhook_events to service_role;`);
  sql(file('supabase/migrations/20261111102045_checkout_followup.sql'));
  sql(file('supabase/migrations/20261111104853_checkout_followup_cooldown.sql'));
  sql(`insert into public.checkout_followup_deliveries (order_id,email,unsubscribe_token)
    values ('00000000-0000-4000-8000-000000000001','legacy@example.invalid','00000000-0000-4000-8000-000000000002');`);
  sql(file(migration));
  sql(file('supabase/migrations/20261129101314_checkout_saved_order_links.sql'));
  sql(file('supabase/migrations/20261129103421_saved_checkout_delivery_edit.sql'));
  const result = sql(file('tests/sql/checkout-followup.sql'));
  sql(file('tests/sql/saved-delivery.sql'));
  await checkConcurrency();
  await checkDeliveryConcurrency();
  const report = { checkedAt: new Date().toISOString(), productionMutations: false, result, concurrentClaims: 'passed', deliveryEditing: 'passed' };
  fs.writeFileSync(path.join(root, 'verification.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} finally {
  command('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop']);
}
