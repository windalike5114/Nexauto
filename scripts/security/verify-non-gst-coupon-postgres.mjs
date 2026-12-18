import {spawn,spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

// Synthetic, disposable local clone only; no environment files or remote connections.
const binary=path.resolve('outputs/b3-security-20261028/runtime/pgsql/bin/psql.exe');
const database='nexauto_welcome_coupon_'+randomUUID().replaceAll('-','');
const args=['-X','-q','-h','127.0.0.1','-p','55437','-U','postgres','-v','ON_ERROR_STOP=1','-At'];
const quote=value=>"'"+String(value).replaceAll("'","''")+"'";
const out='outputs/stripe-nz-release-20261106';
const checks=[];
function sql(query,db=database){
  const result=spawnSync(binary,[...args,'-d',db],{input:query,encoding:'utf8',windowsHide:true,timeout:30000});
  assert.ifError(result.error);assert.equal(result.status,0,result.stderr);return result.stdout.trim();
}
function insert(email,{status='pending',version='2026-11-non-gst-v3',applied=true}={}){
  return `set role service_role; insert into public.orders(email,items_snapshot,pricing_version,reward_state,subtotal,currency,status)
    values(${quote(email)},'{}',${quote(version)},${quote(JSON.stringify({requested:applied,eligible:applied,applied,amountMinor:applied?100:0,reason:applied?'applied':'not_requested'}))}::jsonb,9,'nzd',${quote(status)}) returning id;`;
}
function concurrent(query){
  return new Promise((resolve,reject)=>{
    const child=spawn(binary,[...args,'-d',database],{windowsHide:true});let output='',error='';
    child.stdout.on('data',value=>output+=value);child.stderr.on('data',value=>error+=value);child.on('error',reject);
    child.on('exit',code=>resolve({code,output:output.trim(),error}));child.stdin.end(query);
  });
}
function check(name){checks.push({name,passed:true});console.log(JSON.stringify({passed:checks.length,name}));}
async function rejected(query){const result=await concurrent(query);assert.notEqual(result.code,0);assert.match(result.error,/WELCOME_COUPON_UNAVAILABLE/);}
const connection=JSON.parse(sql("select json_build_object('host',inet_server_addr(),'port',inet_server_port(),'db',current_database());",'postgres'));
assert.deepEqual(connection,{host:'127.0.0.1',port:55437,db:'postgres'});
assert.match(database,/^nexauto_welcome_coupon_[a-f0-9]{32}$/);
sql(`create database ${database} template nexauto_b7_finalcheck;`,'postgres');
try{
  const fingerprint=()=>sql("select md5(coalesce(string_agg(row_to_json(o)::text,'' order by id),'')) from public.orders o;");
  const before=fingerprint();
  sql(fs.readFileSync('supabase/migrations/20261105092500_one_time_welcome_coupon.sql','utf8'));
  sql(fs.readFileSync('supabase/migrations/20261106034547_non_gst_welcome_coupon_guard.sql','utf8'));
  assert.equal(fingerprint(),before);check('migration preserves all existing order data and pricing snapshots');
  assert.equal(sql("select not prosecdef and proconfig @> array['search_path=\"\"'] from pg_proc where oid='public.enforce_one_time_welcome_coupon()'::regprocedure;"),'t');
  for(const role of ['anon','authenticated'])assert.equal(sql(`select has_function_privilege('${role}','public.enforce_one_time_welcome_coupon()','execute');`),'f');
  check('trigger runs as invoker with fixed search path and no public execution grant');
  const email='race-'+randomUUID()+'@example.invalid';
  const raced=await Promise.all(Array.from({length:12},(_,index)=>concurrent(insert(index%2?' '+email.toUpperCase()+' ':email,{version:index%2?'2026-11-welcome-percent-v2':'2026-11-non-gst-v3'}))));
  assert.equal(raced.filter(result=>result.code===0).length,1);
  for(const result of raced.filter(result=>result.code!==0))assert.match(result.error,/WELCOME_COUPON_UNAVAILABLE/);
  assert.equal(sql(`select count(*) from public.orders where lower(btrim(email))=${quote(email)};`),'1');
  check('12 concurrent different checkout requests and email casing variants reserve exactly one coupon');
  const first=raced.find(result=>result.code===0)?.output;assert.ok(first);
  sql(`update public.orders set status='cancelled' where id=${quote(first)};`);
  const replacement=sql(insert(email));assert.notEqual(replacement,first);check('cancelled unpaid checkout releases coupon eligibility');
  sql(`insert into public.inventory_holds(order_id,state,expires_at) values(${quote(replacement)},'committed',now()+interval '1 day');
    update public.orders set status='paid' where id=${quote(replacement)};`);
  await rejected(insert(email));
  sql(`update public.orders set status='refunded' where id=${quote(replacement)};`);
  await rejected(insert(email));check('paid and subsequently refunded orders cannot redeem a second coupon');
  const expiredEmail='released-'+randomUUID()+'@example.invalid',expired=sql(insert(expiredEmail));
  sql(`insert into public.inventory_holds(order_id,state,expires_at) values(${quote(expired)},'released',now()-interval '1 minute');`);
  assert.ok(sql(insert(expiredEmail)));check('released inventory hold permits a fresh checkout without consuming an unpaid coupon');
  const oldEmail='legacy-'+randomUUID()+'@example.invalid';
  sql(insert(oldEmail,{status:'paid',version:'2026-07-v1'}));await rejected(insert(oldEmail));
  check('historical paid fixed-value reward also prevents receiving the new first-order coupon');
  assert.ok(sql(insert(email,{applied:false})));check('ordinary checkout remains available after coupon use');
  fs.mkdirSync(out,{recursive:true});
  fs.writeFileSync(path.join(out,'postgres-receipt.json'),JSON.stringify({checkedAt:new Date().toISOString(),scope:'disposable local PostgreSQL clone',checks},null,2));
}finally{
  // Exact generated database name was checked above; never remove the source test database.
  sql(`drop database ${database} with (force);`,'postgres');
}
