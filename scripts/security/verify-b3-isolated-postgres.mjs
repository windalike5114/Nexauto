import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';

// Deliberately no .env loading or remote connection option. This executable can
// only address the disposable loopback cluster prepared for B3.
const out='outputs/b3-security-20261028';
const binary=path.resolve(`${out}/runtime/pgsql/bin/psql.exe`);
const args=['-X','-q','-h','127.0.0.1','-p','55437','-U','postgres','-d','nexauto_b3_isolated','-v','ON_ERROR_STOP=1','-At'];
const hash=value=>createHash('sha256').update(value).digest('hex');
const literal=value=>"'"+value.replaceAll("'","''")+"'";
function execute(query,expectFailure=false) {
  const p=spawnSync(binary,[...args,'-c',query],{encoding:'utf8',windowsHide:true,timeout:20000,maxBuffer:4*1024*1024});
  if(expectFailure){assert.notEqual(p.status,0,'Expected database denial');return p.stderr;}
  assert.equal(p.status,0,p.stderr);
  return p.stdout.trim();
}
function json(query){return JSON.parse(execute(query));}
const connection=json("select json_build_object('host',inet_server_addr(),'port',inet_server_port(),'database',current_database(),'version',version());");
assert.equal(connection.host,'127.0.0.1');assert.equal(connection.port,55437);assert.equal(connection.database,'nexauto_b3_isolated');

function rpc(network,session,vehicle=null) {
  return `select public.consume_fitment_quota(${literal(network)},${literal(session)},${vehicle?literal(vehicle):'null'},'api');`;
}
function asynchronous(query) {
  return new Promise((resolve,reject)=>{
    const p=spawn(binary,[...args,'-c',query],{windowsHide:true});let stdout='',stderr='';
    p.stdout.on('data',data=>stdout+=data);p.stderr.on('data',data=>stderr+=data);
    p.on('error',reject);p.on('exit',code=>code===0?resolve(JSON.parse(stdout.trim())):reject(new Error(stderr)));
  });
}
if(process.argv[2]==='--worker') {
  const [network,session,kind,start,count]=process.argv.slice(3);
  const rows=[];
  for(let i=0;i<Number(count);i+=6) rows.push(...await Promise.all(Array.from({length:Math.min(6,Number(count)-i)},(_,offset)=>asynchronous(rpc(network,session,kind==='vehicles'?hash(`vehicle:${Number(start)+i+offset}`):null)))));
  process.stdout.write(JSON.stringify(rows));
} else {
  const checks=[];
  const check=(name,actual)=>{assert.ok(actual,name);checks.push({name,passed:true});};
  const targets=['products','product_variants','product_attributes','wiper_sets','wiper_rear_addons','checkout_eligible_product_variants'];
  const bodies=()=>json("select json_object_agg(proname,md5(prosrc)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public';");
  const beforeBodies=bodies();
  check('baseline reproduces existing catalogue INSERT grant',execute("select has_table_privilege('anon','products','INSERT');")==='t');
  execute('grant update(price),insert(sku) on public.product_variants to anon;');
  const migration=fs.readFileSync('supabase/migrations/20261028034803_b3_catalogue_least_privilege_and_internal_function_paths.sql','utf8');
  execute(migration); execute(migration);
  assert.deepEqual(bodies(),beforeBodies);
  check('incremental migration reruns without changing function bodies',true);
  for(const table of targets) {
    for(const role of ['anon','authenticated']) {
      const row=json(`select json_build_object('table_privileges',has_table_privilege('${role}','public.${table}','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'),'column_privileges',has_any_column_privilege('${role}','public.${table}','SELECT,INSERT,UPDATE,REFERENCES'));`);
      check(`${role} cannot read/write ${table} at relation or column level`,!row.table_privileges&&!row.column_privileges);
      assert.match(execute(`set role ${role}; select * from public.${table} limit 1;`,true),/permission denied/i);
      const deletion=execute(`set role ${role}; delete from public.${table} where false;`,true);
      // PostgreSQL rejects DML on this join view before checking DELETE grants.
      // Its explicit relation/column ACL denial is independently asserted above.
      assert.match(deletion,table==='checkout_eligible_product_variants'?/cannot delete from view/i:/permission denied/i);
    }
    check(`service_role retains catalogue SELECT ${table}`,execute(`set role service_role; select count(*)>=0 from public.${table};`)==='t');
  }
  for(const name of ['claim_stripe_webhook_event','complete_stripe_webhook_event','claim_email_event']) {
    check(`${name} pins trusted schemas and temp last`,execute(`select proconfig @> array['search_path=pg_catalog, public, pg_temp'] from pg_proc where proname='${name}';`)==='t');
  }
  execute('create schema b3_shadow; create table b3_shadow.stripe_webhook_events (like public.stripe_webhook_events including all); create table b3_shadow.email_events (like public.email_events including all);');
  const stripe=json("set role service_role; set search_path=b3_shadow,public; select row_to_json(t) from public.claim_stripe_webhook_event('b3-event','fixture') t;");
  assert.equal(stripe.claim_status,'claimed');
  execute("set role service_role; set search_path=b3_shadow,public; select public.complete_stripe_webhook_event('b3-event','processed');");
  assert.equal(json("set role service_role; set search_path=b3_shadow,public; select row_to_json(t) from public.claim_stripe_webhook_event('b3-event','fixture') t;").claim_status,'already_processed');
  assert.equal(json("set role service_role; set search_path=b3_shadow,public; select row_to_json(t) from public.claim_email_event('b3-mail','fixture','synthetic@example.invalid') t;").claim_status,'claimed');
  check('shadow tables cannot intercept privileged webhook/email writes',execute('select (select count(*) from b3_shadow.stripe_webhook_events)+(select count(*) from b3_shadow.email_events);')==='0');
  check('real local event table received the intended write',execute("select count(*) from public.stripe_webhook_events where stripe_event_id='b3-event' and status='processed';")==='1');
  for(const role of ['anon','authenticated']) assert.match(execute(`set role ${role}; select public.claim_email_event('not-allowed','fixture','synthetic@example.invalid');`,true),/permission denied/i);

  const userA='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',userB='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const profileA='aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa',profileB='bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb';
  execute(`insert into auth.users(id) values ('${userA}'),('${userB}'); insert into public.customer_profiles(id,auth_user_id,email) values ('${profileA}','${userA}','a@example.invalid'),('${profileB}','${userB}','b@example.invalid');
    insert into public.customer_addresses(customer_profile_id,recipient_name,line1,city) values ('${profileA}','Fixture A','Synthetic A','Auckland'),('${profileB}','Fixture B','Synthetic B','Auckland');
    insert into public.customer_vehicles(customer_profile_id,auth_user_id,email,make_snapshot,model_snapshot,year) values ('${profileA}','${userA}','a@example.invalid','Fixture','A',2020),('${profileB}','${userB}','b@example.invalid','Fixture','B',2020);`);
  for(const [subject,own,other] of [[userA,profileA,profileB],[userB,profileB,profileA]]) {
    const session=`set role authenticated; set request.jwt.claim.sub='${subject}';`;
    for(const table of ['customer_addresses','customer_vehicles']) {
      const ids=json(`${session} select json_agg(customer_profile_id) from public.${table};`);
      assert.deepEqual(ids,[own]);
      assert.equal(execute(`${session} with changed as (delete from public.${table} where customer_profile_id='${other}' returning id) select count(*) from changed;`),'0');
    }
    assert.match(execute(`${session} update public.customer_addresses set customer_profile_id='${other}' where customer_profile_id='${own}';`,true),/row.level security/i);
    assert.match(execute(`${session} insert into public.customer_addresses(customer_profile_id,recipient_name,line1,city) values ('${other}','Fixture','Synthetic','Auckland');`,true),/row.level security/i);
  }
  check('A/B address and vehicle ownership survives read, delete, insert and reassignment attempts',true);
  execute("insert into public.orders(id) values ('cccccccc-1111-4111-8111-cccccccccccc'); insert into public.order_items(order_id,sku,product_name,qty,unit_price,line_total) values ('cccccccc-1111-4111-8111-cccccccccccc','SYNTHETIC','Fixture',1,1,1);");
  for(const table of ['orders','order_items','stripe_webhook_events','email_events']) {
    assert.ok(Number(execute(`select count(*) from public.${table};`))>0,'Non-vacuous private-table fixture');
    if(execute(`select has_table_privilege('authenticated','public.${table}','SELECT');`)==='t') {
      assert.equal(execute(`set role authenticated; select count(*) from public.${table};`),'0');
    } else assert.match(execute(`set role authenticated; select * from public.${table} limit 1;`,true),/permission denied/i);
  }
  check('ordinary accounts cannot read existing private order/event rows through ACL or RLS',true);

  const runWorker=(network,session,kind,start,count)=>new Promise((resolve,reject)=>{
    const p=spawn(process.execPath,[import.meta.filename,'--worker',network,session,kind,String(start),String(count)],{windowsHide:true});let stdout='',stderr='';
    p.stdout.on('data',data=>stdout+=data);p.stderr.on('data',data=>stderr+=data);
    p.on('error',reject);p.on('exit',code=>code===0?resolve(JSON.parse(stdout)):reject(new Error(stderr)));
  });
  const lab=randomUUID(),network=hash(`network:${lab}`),session=hash(`session:${lab}`);
  const untilMinute=Number(execute('select 60-floor(extract(epoch from clock_timestamp()))::bigint%60;'));
  if(untilMinute<12) await new Promise(resolve=>setTimeout(resolve,(untilMinute+1)*1000));
  let rows=(await Promise.all([runWorker(network,session,'requests',0,48),runWorker(network,session,'requests',48,48)])).flat();
  assert.equal(rows.filter(row=>row.allowed).length,90);assert.equal(rows.filter(row=>row.reason==='request_rate').length,6);
  check('two independent processes: 96 requests allow 90 and reject 6',true);
  const vn=hash(`vehicle-network:${lab}`),vs=hash(`vehicle-session:${lab}`);
  rows=(await Promise.all([runWorker(vn,vs,'vehicles',0,13),runWorker(vn,vs,'vehicles',13,13)])).flat();
  assert.equal(rows.filter(row=>row.allowed).length,24);assert.equal(rows.filter(row=>row.reason==='vehicle_quota').length,2);
  check('two independent processes: 26 distinct models allow 24 and reject 2',true);
  const snapshot=()=>execute(`select json_build_object('buckets',(select json_agg(t order by scope,window_seconds) from public.fitment_quota_buckets t where subject_hash in ('${vn}','${vs}')),'vehicles',(select count(*) from public.fitment_quota_vehicles where subject_hash in ('${vn}','${vs}')));`);
  const beforeDenied=snapshot();assert.equal(json(rpc(vn,vs,hash('new-denied-model'))).allowed,false);assert.equal(snapshot(),beforeDenied);
  check('rejection leaves every request/vehicle bucket unchanged',true);
  const known=rows.findIndex(row=>row.allowed);
  assert.equal(json(rpc(vn,vs,hash(`vehicle:${known}`))).allowed,true);
  execute(`update public.fitment_quota_buckets set vehicle_count=80 where subject_hash='${vs}' and scope='vehicles' and window_seconds=86400;`);
  assert.equal(json(rpc(vn,vs,hash(`vehicle:${known}`))).allowed,true);
  const freshSession=hash(`fresh-cookie:${lab}`);
  execute(`update public.fitment_quota_buckets set vehicle_count=300 where subject_hash='${vn}' and scope='vehicles' and window_seconds=900;`);
  assert.equal(json(rpc(vn,freshSession,hash('unknown-network-model'))).allowed,false);
  check('known models remain usable; daily quota and network identity survive a new session',true);
  const dn=hash(`daily-network:${lab}`),ds=hash(`daily-session:${lab}`),dv=hash('known-daily-model');
  assert.equal(json(rpc(dn,ds,dv)).allowed,true);
  execute(`update public.fitment_quota_buckets set vehicle_count=80 where subject_hash='${ds}' and scope='vehicles' and window_seconds=86400;`);
  assert.equal(json(rpc(dn,ds,dv)).allowed,true);
  assert.equal(json(rpc(dn,ds,hash('new-daily-model'))).allowed,false);
  assert.equal(execute(`select vehicle_count from public.fitment_quota_buckets where subject_hash='${ds}' and scope='vehicles' and window_seconds=900;`),'1');
  check('UTC daily quota rejects a new model while the 15-minute bucket is below its limit',true);
  check('fixed windows use database-clock aligned starts',execute('select bool_and(window_start%window_seconds=0) from public.fitment_quota_buckets;')==='t');
  for(const role of ['anon','authenticated']) assert.match(execute(`set role ${role}; ${rpc(vn,vs)}`,true),/permission denied/i);
  check('quota RPC is service-only',true);

  execute("insert into public.fitment_quota_buckets(subject_hash,scope,window_seconds,window_start,expires_at) select md5('expired:'||g)||md5('expired:'||g),'api',60,0,now()-interval '1 day' from generate_series(1,105) g;");
  execute("insert into public.fitment_quota_vehicles(subject_hash,window_seconds,window_start,vehicle_hash,expires_at) select md5('expired:'||g)||md5('expired:'||g),900,0,md5('expired-vehicle:'||g)||md5('expired-vehicle:'||g),now()-interval '1 day' from generate_series(1,105) g;");
  json(rpc(hash('cleanup-network'),hash('cleanup-session')));
  assert.equal(execute('select count(*) from public.fitment_quota_buckets where expires_at<now();'),'5');
  assert.equal(execute('select count(*) from public.fitment_quota_vehicles where expires_at<now();'),'5');
  json(rpc(hash('cleanup-network'),hash('cleanup-session')));
  assert.equal(execute('select count(*) from public.fitment_quota_buckets where expires_at<now();'),'0');
  assert.equal(execute('select count(*) from public.fitment_quota_vehicles where expires_at<now();'),'0');
  check('TTL cleanup deletes at most 100 expired buckets and model records per accepted call',true);
  assert.equal(execute('select count(*) from public.customer_profiles;'),'2');assert.equal(execute('select count(*) from public.orders;'),'1');
  check('quota tests and cleanup leave synthetic business fixtures unchanged',true);
  const report={checkedAt:new Date().toISOString(),connection,source:'Read-only production system metadata, empty local schema, synthetic fixtures only',productionMutations:false,checks,passed:checks.length};
  fs.writeFileSync(`${out}/isolated-postgres-verification.json`,JSON.stringify(report,null,2));
  console.log(JSON.stringify({passed:checks.length,failed:0,version:connection.version}));
}
