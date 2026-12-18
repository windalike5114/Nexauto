import {spawnSync,spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const binary=path.resolve('outputs/b3-security-20261028/runtime/pgsql/bin/psql.exe');
const args=['-X','-q','-h','127.0.0.1','-p','55437','-U','postgres','-d','nexauto_b3_isolated','-v','ON_ERROR_STOP=1','-At'];
const literal=value=>"'"+value.replaceAll("'","''")+"'", hash=value=>createHash('sha256').update(value).digest('hex');
function sql(query,denied=false){const result=spawnSync(binary,[...args,'-c',query],{encoding:'utf8',windowsHide:true,timeout:20000});if(denied){assert.notEqual(result.status,0);return result.stderr;}assert.equal(result.status,0,result.stderr);return result.stdout.trim();}
const connection=JSON.parse(sql("select json_build_object('host',inet_server_addr(),'port',inet_server_port(),'db',current_database());"));assert.equal(connection.host,'127.0.0.1');assert.equal(connection.port,55437);assert.equal(connection.db,'nexauto_b3_isolated');
const order={email:'synthetic@example.invalid',customer_name:'Synthetic',shipping_address:{},items_snapshot:{},checkout_version:'b4-test',pricing_version:'b4-test',pricing_snapshot:{},reward_state:{},subtotal:10,currency:'nzd',status:'pending'};
const items=[{sku:'B4-SYNTHETIC',product_name:'Synthetic',attributes:{},qty:1,unit_price:10,line_subtotal:10,line_discount:0,line_total:10,source_line_key:'synthetic',vehicle_snapshot:{},product_snapshot:{}}];
function prepare(subject,key,content=hash('content'),o=order,i=items,v=null,payment='{"synthetic":true}'){
  return `set role service_role; select public.prepare_checkout_attempt(${literal(subject)},${literal(key)},${literal(content)},${literal(JSON.stringify(o))}::jsonb,${literal(JSON.stringify(i))}::jsonb,${v?literal(JSON.stringify(v))+'::jsonb':'null'},${literal(payment)});`;
}
if(process.argv[2]==='--worker'){
  const result=JSON.parse(sql(prepare(process.argv[3],process.argv[4])));process.stdout.write(JSON.stringify(result));
}else{
  const checks=[],check=name=>checks.push({name,passed:true});const subject=hash(randomUUID()),key=randomUUID();
  const counts=()=>sql("select json_build_array((select count(*) from public.orders),(select count(*) from public.order_items),(select count(*) from public.order_vehicle_snapshots),(select count(*) from public.checkout_attempts));");
  function worker(){return new Promise((resolve,reject)=>{const child=spawn(process.execPath,[process.argv[1],'--worker',subject,key],{windowsHide:true});let out='',err='';child.stdout.on('data',v=>out+=v);child.stderr.on('data',v=>err+=v);child.on('error',reject);child.on('exit',code=>code===0?resolve(JSON.parse(out)):reject(new Error(err)));});}
  const before=JSON.parse(counts());const results=await Promise.all(Array.from({length:12},worker));
  assert.equal(new Set(results.map(result=>result.order_id)).size,1);const after=JSON.parse(counts());assert.deepEqual(after.map((n,i)=>n-before[i]),[1,1,0,1]);check('12 independent Node/psql processes create exactly one order, line and durable attempt');
  const first=results[0];assert.equal(first.payment_json,'{"synthetic":true}');
  assert.match(sql(prepare(subject,key,hash('different')),true),/CHECKOUT_CONFLICT/);assert.deepEqual(JSON.parse(counts()),after);check('same subject/key with different content conflicts without additional writes');
  const other=JSON.parse(sql(prepare(hash('other:'+subject),key)));assert.notEqual(other.order_id,first.order_id);check('same request key from a different subject cannot recover the original order');
  for(const [name,o,i,v,p] of [
    ['order', {...order,subtotal:1e12},items,null,'{}'],
    ['line',order,[{...items[0],qty:0}],null,'{}'],
    ['vehicle',order,items,{make_snapshot:null,model_snapshot:'Synthetic',year:2020},'{}'],
    ['attempt',order,items,null,'x']
  ]){const initial=counts();sql(prepare(subject,randomUUID(),hash(name),o,i,v,p),true);assert.equal(counts(),initial);check(`${name} insertion failure rolls back all order/line/vehicle/attempt writes`);}
  const finish=(session,url='https://checkout.stripe.test/synthetic')=>`set role service_role; select public.finish_checkout_attempt(${literal(subject)},${literal(key)},${literal(hash('content'))},${literal(first.order_id)},${literal(session)},${literal(url)});`;
  sql(finish('cs_b4_synthetic_'+key));sql(finish('cs_b4_synthetic_'+key));assert.match(sql(finish('cs_b4_conflict_'+key),true),/CHECKOUT_CONFLICT/);check('session attachment is repeatable and refuses replacing a different payment session');
  const resumed=JSON.parse(sql(`set role service_role; select public.find_checkout_attempt(${literal(subject)},${literal(key)},${literal(hash('content'))});`));assert.equal(resumed.session_id,'cs_b4_synthetic_'+key);assert.equal(resumed.payment_json,first.payment_json);check('process restart recovers frozen payment parameters and attached session');
  for(const role of ['anon','authenticated']){
    assert.match(sql(`set role ${role}; select * from public.checkout_attempts;`,true),/permission denied/);
    assert.match(sql(`set role ${role}; select public.find_checkout_attempt(${literal(subject)},${literal(key)},${literal(hash('content'))});`,true),/permission denied/);check(`${role} cannot read private attempts or execute attempt RPC`);
  }
  const snapshotItem={product_id:'wiper_set',variant_id:'synthetic-set',sku:'B4-WIPER',product_name:'Synthetic pair',attributes:{driver_length:'24"',passenger_length:'18"'},qty:1,unit_price:10,line_total:10,source_line_key:'synthetic'};
  const paidDraft={...order,items_snapshot:{items:[snapshotItem],vehicle:{make:'Synthetic',model:'Model',year:2020}}};
  const pending=JSON.parse(sql(prepare(subject,randomUUID(),hash('paid'),paidDraft,[{...items[0],sku:'B4-WIPER',attributes:{...snapshotItem.attributes,logical_product_id:'wiper_set',finalisation_line_key:'synthetic'}}])));
  const session='cs_atomic_'+randomUUID();
  const finalise=(amount=1000,currency='nzd',sessionId=session)=>`set role service_role; select public.finalise_checkout_payment(${literal(pending.order_id)},${literal(sessionId)},'pi_synthetic',${literal(currency)},${amount},'{"stripe":{"payment_status":"paid"}}'::jsonb);`;
  const initial=counts();assert.match(sql(finalise(999),true),/CHECKOUT_AMOUNT_MISMATCH/);assert.match(sql(finalise(1000,'usd'),true),/CHECKOUT_AMOUNT_MISMATCH/);assert.equal(counts(),initial);check('amount and currency mismatches cannot publish paid or materialise dependent rows');
  sql("create function public.__b4_synthetic_failure() returns trigger language plpgsql as $$ begin raise exception 'Synthetic fulfilment failure'; end $$; create trigger __b4_synthetic_failure before insert on public.order_wiper_fulfillment for each row execute function public.__b4_synthetic_failure();");
  try{assert.match(sql(finalise(),true),/Synthetic fulfilment failure/);assert.equal(counts(),initial);assert.equal(sql(`select status||':'||coalesce(order_number,'none') from public.orders where id=${literal(pending.order_id)};`),'pending:none');}
  finally{sql('drop trigger __b4_synthetic_failure on public.order_wiper_fulfillment; drop function public.__b4_synthetic_failure();');}
  check('fulfilment failure rolls back paid, order number assignment and vehicle snapshot');
  const finalWorkers=()=>new Promise((resolve,reject)=>{const child=spawn(binary,[...args,'-c',finalise()],{windowsHide:true});let out='',err='';child.stdout.on('data',v=>out+=v);child.stderr.on('data',v=>err+=v);child.on('error',reject);child.on('exit',code=>code===0?resolve(out.trim()):reject(new Error(err)));});
  const numbers=await Promise.all(Array.from({length:6},finalWorkers));assert.equal(new Set(numbers).size,1);assert.match(numbers[0],/^NEX/);
  const finalCounts=JSON.parse(sql(`select json_build_array((select count(*) from public.order_items where order_id=${literal(pending.order_id)}),(select count(*) from public.order_vehicle_snapshots where order_id=${literal(pending.order_id)}),(select count(*) from public.order_wiper_fulfillment where order_id=${literal(pending.order_id)}));`));assert.deepEqual(finalCounts,[1,1,1]);check('six concurrent paid finalisations share one order number and exactly one line, vehicle and fulfilment');
  assert.match(sql(finalise(1000,'nzd','cs_wrong'),true),/CHECKOUT_SESSION_MISMATCH/);
  sql(`update public.orders set status='refunded' where id=${literal(pending.order_id)};`);assert.match(sql(finalise(),true),/CHECKOUT_STATE_CONFLICT/);assert.equal(sql(`select status from public.orders where id=${literal(pending.order_id)};`),'refunded');check('wrong payment session and late paid events cannot replace identifiers or resurrect refunded orders');
  assert.match(sql(`set role anon; select public.finalise_checkout_payment(${literal(pending.order_id)},'x',null,'nzd',1000,'{}'::jsonb);`,true),/permission denied/);check('public callers cannot execute payment finalisation RPC');
  const report={checkedAt:new Date().toISOString(),connection,productionMutations:false,checks,passed:checks.length};fs.writeFileSync('outputs/b4-checkout-20261028/isolated-postgres.json',JSON.stringify(report,null,2));console.log(JSON.stringify({passed:checks.length,failed:0}));
}
