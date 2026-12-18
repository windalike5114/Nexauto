import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';

const bin = path.resolve('outputs/b3-security-20261028/runtime/pgsql/bin');
const out = path.resolve('outputs/christmas-2026');
const work = fs.mkdtempSync(path.join(out, 'postgres-'));
const data = path.join(work, 'data');
const args = ['-X','-q','-h','127.0.0.1','-p','55448','-U','postgres','-d','postgres','-At','-v','ON_ERROR_STOP=1'];
const migration = 'supabase/migrations/20261130094727_christmas_preserve_welcome_coupon.sql';
function command(name, parameters, input) {
  const result = spawnSync(path.join(bin, name+'.exe'), parameters,
    {input,encoding:'utf8',windowsHide:true,timeout:30000,stdio:name==='pg_ctl'?'ignore':'pipe'});
  assert.ifError(result.error);
  assert.equal(result.status,0,result.stderr);
  return (result.stdout ?? '').trim();
}
const sql = query => command('psql',args,query);
function concurrent(query) {
  return new Promise((resolve,reject) => {
    const child = spawn(path.join(bin,'psql.exe'),args,{windowsHide:true});
    let output='',error='';
    child.stdout.on('data',value=>output+=value);
    child.stderr.on('data',value=>error+=value);
    child.on('error',reject);
    child.on('exit',code=>resolve({code,output:output.trim(),error}));
    child.stdin.end(query);
  });
}
function preservationChecks() {
  for (const [at,campaign,reward,expected] of [
    ['2026-11-30T10:59:59Z','christmas-2026',false,'f'],
    ['2026-11-30T11:00:00Z','christmas-2026',false,'t'],
    ['2026-12-24T10:59:59Z','christmas-2026',false,'t'],
    ['2026-12-24T11:00:00Z','christmas-2026',false,'f'],
    ['2026-12-01T00:00:00Z','christmas-2026',true,'f'],
    ['2026-12-01T00:00:00Z','other',false,'f'],
    ['2026-11-10T00:00:00Z','black-friday-2026',false,'t'],
  ]) {
    assert.equal(sql(`set role service_role; select public.campaign_preserves_welcome_coupon('${at}','{"campaignId":"${campaign}"}','{"applied":${reward}}');`),expected);
  }
}
function eligibilityChecks() {
  sql(`insert into public.orders(email,status,created_at,pricing_snapshot,reward_state) values
    ('saved@example.invalid','paid','2026-12-01T00:00:00Z','{"campaignId":"christmas-2026"}','{"applied":false}'),
    ('refunded@example.invalid','refunded','2026-12-01T00:00:00Z','{"campaignId":"christmas-2026"}','{"applied":false}'),
    ('ordinary@example.invalid','paid','2026-12-01T00:00:00Z','{}','{"applied":false}'),
    ('used@example.invalid','paid','2026-12-01T00:00:00Z','{"campaignId":"christmas-2026"}','{"applied":true}');`);
  for (const [email,expected] of [['saved','f'],['refunded','f'],['ordinary','t'],['used','t']]) {
    assert.equal(sql(`set role service_role; select public.has_welcome_coupon_disqualifying_order('${email}@example.invalid');`),expected);
  }
}
async function concurrencyCheck() {
  sql(`create trigger welcome_coupon_once before insert on public.orders for each row
    when (new.reward_state->>'applied'='true') execute function public.enforce_one_time_welcome_coupon();`);
  const results = await Promise.all(Array.from({length:8},()=>concurrent(`set role service_role;
    insert into public.orders(email,status,created_at,pricing_snapshot,reward_state)
    values('race@example.invalid','pending',clock_timestamp(),'{}','{"applied":true}');`)));
  assert.equal(results.filter(result=>result.code===0).length,1);
  assert.equal(results.filter(result=>result.error.includes('WELCOME_COUPON_UNAVAILABLE')).length,7);
}

command('initdb',['-D',data,'-U','postgres','-A','trust','--no-locale','-E','UTF8']);
command('pg_ctl',['-D',data,'-l',path.join(work,'server.log'),'-o','-h 127.0.0.1 -p 55448','-w','start']);
try {
  sql(`create role anon; create role authenticated; create role service_role bypassrls;
    create table public.orders(id uuid primary key default gen_random_uuid(),email text,status text,created_at timestamptz,pricing_snapshot jsonb,reward_state jsonb);
    create table public.inventory_holds(order_id uuid,state text);
    grant select,insert on public.orders to service_role;
    grant select on public.inventory_holds to service_role;
    insert into public.orders(email,status,created_at,pricing_snapshot,reward_state)
    values('historical@example.invalid','paid','2026-10-01T00:00:00Z','{}','{}');`);
  sql(fs.readFileSync('supabase/migrations/20261107120000_black_friday_preserve_welcome_coupon.sql','utf8'));
  const fingerprint = sql('select md5(string_agg(row_to_json(o)::text,\'\' order by id)) from public.orders o;');
  sql(fs.readFileSync(migration,'utf8'));
  assert.equal(sql('select md5(string_agg(row_to_json(o)::text,\'\' order by id)) from public.orders o;'),fingerprint);
  preservationChecks();
  eligibilityChecks();
  await concurrencyCheck();
  for (const role of ['anon','authenticated']) assert.equal(sql(`select has_function_privilege('${role}','public.campaign_preserves_welcome_coupon(timestamptz,jsonb,jsonb)','execute');`),'f');
  assert.equal(sql("select not prosecdef and proconfig @> array['search_path=\"\"'] from pg_proc where oid='public.campaign_preserves_welcome_coupon(timestamptz,jsonb,jsonb)'::regprocedure;"),'t');
  const receipt = {localSyntheticOnly:true,productionMutations:false,historicalOrdersUnchanged:true,boundaries:true,eligibility:true,concurrentAttempts:8,successfulClaims:1,restrictedPrivileges:true};
  fs.writeFileSync(path.join(out,'postgres-receipt.json'),JSON.stringify(receipt,null,2));
  console.log(JSON.stringify(receipt));
} finally {
  command('pg_ctl',['-D',data,'-m','fast','-w','stop']);
}
