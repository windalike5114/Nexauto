import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {spawnSync,spawn} from 'node:child_process';

const root=path.resolve('outputs/wiper-connectors-20261216');fs.mkdirSync(root,{recursive:true});
const bin=path.resolve('outputs/b3-security-20261028/runtime/pgsql/bin');
const work=fs.mkdtempSync(path.join(root,'postgres-')),data=path.join(work,'data');
const args=['-X','-q','-h','127.0.0.1','-p','55453','-U','postgres','-d','postgres','-At','-v','ON_ERROR_STOP=1'];
function command(name,parameters,input){
  const r=spawnSync(path.join(bin,name+'.exe'),parameters,{input,encoding:'utf8',windowsHide:true,timeout:30000,stdio:name==='pg_ctl'?'ignore':'pipe'});
  assert.ifError(r.error);assert.equal(r.status,0,r.stderr);return (r.stdout??'').trim();
}
const sql=query=>command('psql',args,query),quote=value=>"'"+String(value).replaceAll("'","''")+"'",json=value=>quote(JSON.stringify(value))+'::jsonb';
const snapshot=(position='front_pair',status='selected')=>({version:1,position,status,driverConnector:'2',passengerConnector:'2',rearConnector:'R1',driverLengthIn:26,passengerLengthIn:16,rearLengthIn:12});
const item=(sku,key,snap)=>({sku,product_name:'Synthetic',qty:1,unit_price:10,line_subtotal:10,line_discount:0,line_total:10,source_line_key:key,
  attributes:{logical_product_id:sku.startsWith('WPR')?'wiper_rear_addon':'wiper_set',driver_length:'26"',passenger_length:'16"',finalisation_line_key:key},
  product_snapshot:snap?{wiper_connectors:snap}:{},vehicle_snapshot:{}});
function prepare(key,items){
  const order={email:'synthetic@example.invalid',customer_name:'Synthetic',shipping_address:{},items_snapshot:{items},checkout_version:'test',pricing_version:'test',pricing_snapshot:{},reward_state:{},subtotal:items.length*10,currency:'nzd',status:'pending'};
  return `set role service_role; select public.prepare_checkout_attempt('${'a'.repeat(64)}',${quote(key)},'${'b'.repeat(64)}',${json(order)},${json(items)},null,'{}');`;
}
function concurrent(query){return new Promise((resolve,reject)=>{
  const child=spawn(path.join(bin,'psql.exe'),args,{windowsHide:true});let out='',err='';
  child.stdout.on('data',v=>out+=v);child.stderr.on('data',v=>err+=v);child.on('error',reject);
  child.on('exit',code=>code===0?resolve(JSON.parse(out.trim())):reject(Error(err)));child.stdin.end(query);
});}
command('initdb',['-D',data,'-U','postgres','-A','trust','--no-locale','-E','UTF8']);
command('pg_ctl',['-D',data,'-l',path.join(work,'server.log'),'-o','-h 127.0.0.1 -p 55453','-w','start']);
try{
  sql(`create role anon; create role authenticated; create role service_role bypassrls;
    create table orders(id uuid primary key default gen_random_uuid(),order_number text,email text,customer_name text,shipping_address jsonb,billing_address jsonb,
      items_snapshot jsonb,checkout_version text,pricing_version text,pricing_snapshot jsonb,reward_state jsonb,subtotal numeric,currency text,status text,
      stripe_session_id text,stripe_payment_intent_id text,updated_at timestamptz default now());
    create table order_items(id uuid primary key default gen_random_uuid(),order_id uuid references orders(id),product_id uuid,variant_id uuid,sku text,
      product_name text,attributes jsonb,qty integer,unit_price numeric,line_subtotal numeric,line_discount numeric,line_total numeric,source_line_key text,
      vehicle_catalog_application_id text,wiper_set_id uuid,vehicle_snapshot jsonb,product_snapshot jsonb,unique(order_id,source_line_key));
    create table order_vehicle_snapshots(order_id uuid,vehicle_catalog_application_id text,make_snapshot text,model_snapshot text,year integer);
    create table order_wiper_fulfillment(id uuid primary key default gen_random_uuid(),order_id uuid references orders(id),order_item_id uuid references order_items(id),
      vehicle_catalog_application_id text,wiper_set_id uuid,driver_length_in numeric,passenger_length_in numeric,rear_length_in numeric,driver_connector text,
      passenger_connector text,rear_connector text,connector_status text not null check(connector_status in ('pending','selected','packed','fulfilled','issue')));
    create function allocate_nex_order_number(uuid) returns text language sql as 'select ''NEX-SYNTHETIC''::text';
    grant select,insert,update on all tables in schema public to service_role;`);
  sql(fs.readFileSync('supabase/migrations/20261028034902_b4_atomic_checkout_attempts.sql','utf8'));
  const legacy=JSON.parse(sql(prepare('legacy',[item('WPFP1626','legacy',null)]))).order_id;
  sql(fs.readFileSync('supabase/migrations/20261216102044_order_wiper_connector_snapshots.sql','utf8'));
  assert.equal(sql('select count(*) from order_wiper_fulfillment'),'0');
  const rows=[item('WPFP1626','pair',snapshot()),item('WPFP0026','single',snapshot('front_single')),item('WPR12','rear',snapshot('rear')),
    item('WPFP1626','unknown',snapshot('front_pair','pending')),item('WPR12','conflict',snapshot('rear','issue'))];
  const results=await Promise.all(Array.from({length:8},()=>concurrent(prepare('replay',rows))));
  assert.equal(new Set(results.map(row=>row.order_id)).size,1);const id=results[0].order_id;
  assert.equal(sql(`select count(*) from order_wiper_fulfillment where order_id=${quote(id)}`),'5');
  assert.equal(sql(`select string_agg(coalesce(f.driver_connector,'-')||'/'||coalesce(f.passenger_connector,'-')||'/'||coalesce(f.rear_connector,'-'),',' order by i.source_line_key)
    from order_wiper_fulfillment f join order_items i on i.id=f.order_item_id where f.order_id=${quote(id)}`),'-/-/-,2/2/-,-/-/R1,2/-/-,-/-/-');
  assert.equal(sql(`select count(*) from order_wiper_fulfillment where order_id=${quote(legacy)}`),'0');
  sql(`set role service_role; select finalise_checkout_payment(${quote(id)},'cs_synthetic','pi_synthetic','nzd',5000,'{"stripe":{"payment_status":"paid"}}');
    select finalise_checkout_payment(${quote(id)},'cs_synthetic','pi_synthetic','nzd',5000,'{"stripe":{"payment_status":"paid"}}');`);
  assert.equal(sql(`select count(*) from order_wiper_fulfillment where order_id=${quote(id)}`),'5');
  const before=sql('select count(*) from orders');
  assert.throws(()=>sql(prepare('invalid',[item('WPFP1626','bad',{...snapshot(),driverConnector:null})])),/WIPER_CONNECTOR_SNAPSHOT_INVALID/);
  assert.equal(sql('select count(*) from orders'),before);
  for(const role of ['anon','authenticated'])assert.throws(()=>sql(`set role ${role}; insert into order_items(order_id,sku) values(${quote(id)},'WPR12');`),/permission denied/);
  const report={localSyntheticOnly:true,realPayments:0,concurrentRetries:8,oneOrder:true,oneFulfilmentPerLine:true,pendingAndIssueNeverCopyCodes:true,
    singleAndRearPositionsIsolated:true,paymentReplayNoDuplicates:true,invalidSnapshotRollsBack:true,historicalBackfill:false,anonymousWritesDenied:true};
  fs.writeFileSync(path.join(root,'postgres-verification.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{command('pg_ctl',['-D',data,'-m','fast','-w','stop']);}

