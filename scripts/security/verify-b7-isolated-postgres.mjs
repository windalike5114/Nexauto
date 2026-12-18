import {spawn,spawnSync} from 'node:child_process';
import {randomUUID,createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const out='outputs/b7-inventory-20261028',binary=path.resolve('outputs/b3-security-20261028/runtime/pgsql/bin/psql.exe');
// No environment loading, remote URL, arbitrary port or database override.
const args=['-X','-q','-h','127.0.0.1','-p','55437','-U','postgres','-d','nexauto_b7_finalcheck','-v','ON_ERROR_STOP=1','-At'];
const q=value=>"'"+String(value).replaceAll("'","''")+"'",json=value=>q(JSON.stringify(value))+'::jsonb',hash=value=>createHash('sha256').update(value).digest('hex');
function sql(query,denied=false){const r=spawnSync(binary,args,{input:query,encoding:'utf8',windowsHide:true,timeout:20000});assert.ifError(r.error);if(denied){assert.notEqual(r.status,0);return r.stderr;}assert.equal(r.status,0,r.stderr);return r.stdout.trim();}
const read=query=>JSON.parse(sql(query)),service=query=>sql('set role service_role; '+query);
const connection=read("select json_build_object('host',inet_server_addr(),'port',inet_server_port(),'database',current_database());");
assert.deepEqual(connection,{host:'127.0.0.1',port:55437,database:'nexauto_b7_finalcheck'});
if(!read("select count(*) from information_schema.columns where table_schema='public' and table_name='vehicle_catalog_wiper_fitments' and column_name='front_connector';"))sql(fs.readFileSync('supabase/migrations/20261029192324_wiper_application_connectors_no_stock.sql','utf8'));
const checks=[],check=name=>{checks.push({name,passed:true});console.log(JSON.stringify({passed:checks.length,case:name}));};
const actor=randomUUID(),prefix='B7-'+randomUUID().slice(0,8),subject=hash(randomUUID());
function concurrent(query){return new Promise((resolve,reject)=>{const child=spawn(binary,[...args,'-c','set role service_role; '+query],{windowsHide:true});let output='',error='';child.stdout.on('data',value=>output+=value);child.stderr.on('data',value=>error+=value);child.on('error',reject);child.on('exit',code=>resolve({code,output:output.trim(),error}));});}
sql("insert into public.categories(slug,name) values('b7-synthetic','Synthetic') on conflict do nothing;");
function variant(label,stock){const id=randomUUID(),product=randomUUID(),sku=prefix+'-'+label;sql(`insert into public.products(id,slug,name,category_slug,price) values(${q(product)},${q(sku)},'Synthetic','b7-synthetic',10);insert into public.product_variants(id,product_id,sku,price,stock) values(${q(id)},${q(product)},${q(sku)},10,${stock});`);return {id,product,sku,key:'variant:'+id};}
function draft(lines,key=randomUUID()){
  const items=lines.map((line,i)=>({product_id:line.product??null,variant_id:line.id??null,sku:line.sku,product_name:'Synthetic',attributes:{vehicle_label:'Synthetic '+i},qty:line.qty??1,unit_price:10,line_subtotal:10*(line.qty??1),line_discount:0,line_total:10*(line.qty??1),source_line_key:'line-'+i,vehicle_snapshot:{},product_snapshot:{}}));
  const amount=items.reduce((n,line)=>n+line.line_total,0),order={email:'synthetic@example.invalid',customer_name:'Synthetic',shipping_address:{},items_snapshot:{items},checkout_version:'b7-synthetic',pricing_version:'b7-synthetic',pricing_snapshot:{},reward_state:{},subtotal:amount,currency:'nzd',status:'pending'};
  return {key,amount,query:`select public.prepare_checkout_attempt(${q(subject)},${q(key)},${q(hash(key))},${json(order)},${json(items)},null,'{}');`};
}
function prepare(lines,key){const d=draft(lines,key),row=JSON.parse(service(d.query));return {...d,orderId:row.order_id,session:'cs_'+row.order_id,intent:'pi_'+row.order_id};}
function finish(order){service(`select public.finish_inventory_checkout_attempt(${q(subject)},${q(order.key)},${q(hash(order.key))},${q(order.orderId)},${q(order.session)},'https://checkout.stripe.test/synthetic');`);}
function finalise(order,changes={}){return `select public.finalise_inventory_payment(${q(order.orderId)},${q(changes.session??order.session)},${q(order.intent)},${q(changes.currency??'nzd')},${changes.amount??order.amount*100},'{"stripe":{"payment_status":"paid"}}'::jsonb);`;}
function close(order,reason='expired',session=order.session){return `select public.close_inventory_checkout(${q(order.orderId)},${q(session)},null,${q(reason)});`;}
const unit=item=>read(`select json_build_array(on_hand,reserved,revision) from public.inventory_units where unit_key=${q(item.key)};`);
const counts=()=>sql("select json_build_array((select count(*) from public.orders),(select count(*) from public.order_items),(select count(*) from public.checkout_attempts),(select count(*) from public.inventory_holds));");

const single=variant('single',1),initial=counts(),attempts=Array.from({length:12},()=>draft([single]));
const competed=await Promise.all(attempts.map(attempt=>concurrent(attempt.query)));assert.equal(competed.filter(r=>r.code===0).length,1);assert.ok(competed.filter(r=>r.code!==0).every(r=>r.error.includes('INVENTORY_UNAVAILABLE')));
assert.deepEqual(unit(single).slice(0,2),[1,1]);const difference=JSON.parse(counts()).map((v,i)=>v-JSON.parse(initial)[i]);assert.deepEqual(difference,[1,1,1,1]);check('12 independent database processes competing for stock 1 create exactly one complete order and reservation');
const repeated=variant('repeat',2),same=draft([repeated]);const recovered=await Promise.all(Array.from({length:8},()=>concurrent(same.query)));assert.ok(recovered.every(r=>r.code===0));assert.equal(new Set(recovered.map(r=>JSON.parse(r.output).order_id)).size,1);assert.deepEqual(unit(repeated).slice(0,2),[2,1]);check('eight retries of one durable attempt reserve stock exactly once');
const split=variant('split',1),splitBefore=counts();assert.match(sql('set role service_role; '+draft([split,split]).query,true),/INVENTORY_UNAVAILABLE/);assert.equal(counts(),splitBefore);assert.deepEqual(unit(split).slice(0,2),[1,0]);check('same SKU on two vehicle rows consumes combined demand and insufficient stock rolls back all writes');

const paidStock=variant('paid',1),paid=prepare([paidStock]);finish(paid);
for(const change of [{amount:999},{currency:'usd'},{session:'cs_wrong'}])assert.match(sql('set role service_role; '+finalise(paid,change),true),/CHECKOUT_/);
assert.deepEqual(unit(paidStock).slice(0,2),[1,1]);check('amount, currency and session mismatches cannot consume stock');
assert.match(sql(`set role service_role;select public.finalise_checkout_payment(${q(paid.orderId)},${q(paid.session)},${q(paid.intent)},'nzd',1000,'{"stripe":{"payment_status":"paid"}}');`,true),/INVENTORY_NOT_COMMITTED/);assert.deepEqual(unit(paidStock).slice(0,2),[1,1]);check('old B4 finalisation cannot bypass the paid stock guard');
const payments=await Promise.all(Array.from({length:6},()=>concurrent(finalise(paid))));assert.ok(payments.every(r=>r.code===0),JSON.stringify(payments));assert.equal(new Set(payments.map(r=>r.output)).size,1);assert.deepEqual(unit(paidStock).slice(0,2),[0,0]);assert.equal(sql(`select count(*) from public.inventory_movements where order_id=${q(paid.orderId)} and kind='commit';`),'1');check('six payment confirmations publish one paid order and one stock commit');
service(close(paid));assert.deepEqual(unit(paidStock).slice(0,2),[0,0]);check('an expiration arriving after payment cannot release committed stock');

const releasedStock=variant('released',1),released=prepare([releasedStock]);finish(released);
assert.match(sql('set role service_role;'+close(released,'expired','cs_wrong'),true),/CHECKOUT_SESSION_MISMATCH/);
assert.match(sql(`set role service_role;select public.close_inventory_checkout(${q(released.orderId)},null,null,'expired');`,true),/CHECKOUT_SESSION_MISMATCH/);assert.deepEqual(unit(releasedStock).slice(0,2),[1,1]);check('unknown and absent payment identities cannot release a hold');
const releases=await Promise.all([concurrent(close(released)),concurrent(close(released,'cancelled')),concurrent(close(released))]);assert.ok(releases.every(r=>r.code===0));assert.deepEqual(unit(releasedStock).slice(0,2),[1,0]);assert.equal(sql(`select count(*) from public.inventory_movements where order_id=${q(released.orderId)} and kind='release';`),'1');check('concurrent expired/cancelled events release a hold once');
const nextBuyer=prepare([releasedStock]);finish(nextBuyer);
const late=await Promise.all(Array.from({length:5},()=>concurrent(finalise(released))));assert.ok(late.every(r=>r.code===0));assert.ok(late.every(r=>JSON.parse(r.output).inventory_state==='review'));assert.deepEqual(unit(releasedStock).slice(0,2),[1,1]);assert.equal(sql(`select count(*) from public.inventory_payment_reviews where order_id=${q(released.orderId)};`),'1');check('late valid payment queues one review without consuming the next buyer reservation');
assert.match(sql(`set role service_role;select public.fulfil_inventory_review(${q(released.orderId)},${q(actor)});`,true),/INVENTORY_UNAVAILABLE/);assert.deepEqual(unit(releasedStock).slice(0,2),[1,1]);check('manual late-payment approval still checks stock and rolls back on shortage');
service(close(nextBuyer));const resolutions=await Promise.all(Array.from({length:5},()=>concurrent(`select public.fulfil_inventory_review(${q(released.orderId)},${q(actor)});`)));assert.ok(resolutions.every(r=>r.code===0),JSON.stringify(resolutions));assert.deepEqual(unit(releasedStock).slice(0,2),[0,0]);assert.equal(sql(`select status from public.orders where id=${q(released.orderId)};`),'paid');check('repeated manual approval commits available stock and finalises one formerly cancelled order');

const staleStock=variant('sync',3),revision=unit(staleStock)[2],stale=prepare([staleStock]);finish(stale);
const adjust=(quantity,version,ref=randomUUID())=>`select public.adjust_inventory_unit(${q(staleStock.key)},${quantity},${version},${q(ref)},${q(actor)});`;
assert.match(sql('set role service_role;'+adjust(9,revision),true),/INVENTORY_STALE/);assert.match(sql('set role service_role;'+adjust(0,unit(staleStock)[2]),true),/INVENTORY_BELOW_RESERVED/);assert.match(sql(`update public.product_variants set stock=999 where id=${q(staleStock.id)};`,true),/INVENTORY_USE_VERSIONED_UPDATE/);
const request=randomUUID(),adjustment=adjust(5,unit(staleStock)[2],request);service(adjustment);service(adjustment);assert.deepEqual(unit(staleStock).slice(0,2),[5,1]);assert.equal(sql(`select stock from public.product_variants where id=${q(staleStock.id)};`),'4');check('versioned stock sync preserves reservations, refuses stale/below-reserved counts, and maintains available-stock projection');

const returnsStock=variant('returns',5),returns=prepare([{...returnsStock,qty:3}]);finish(returns);service(finalise(returns));assert.deepEqual(unit(returnsStock).slice(0,2),[2,0]);
const refund=(amount,id)=>`select public.record_inventory_refund(${q(returns.orderId)},${q(id)},${q(returns.intent)},'nzd',${amount});`;
const refund1='re_'+randomUUID();service(refund(1000,refund1));service(refund(1000,refund1));assert.deepEqual(unit(returnsStock).slice(0,2),[2,0]);assert.equal(sql(`select status from public.orders where id=${q(returns.orderId)};`),'paid');check('partial refund and duplicate refund facts do not restock or mark the whole order refunded');
const receive=(qty,restockable,ref)=>`select public.receive_inventory_return(${q(returns.orderId)},${q(returnsStock.sku)},${qty},${restockable},${q(ref)},${q(actor)});`;
const receipt=randomUUID();service(receive(1,true,receipt));service(receive(1,true,receipt));assert.equal(unit(returnsStock)[0],3);assert.match(sql('set role service_role;'+receive(2,true,receipt),true),/INVENTORY_CONFLICT/);service(receive(1,false,randomUUID()));assert.equal(unit(returnsStock)[0],3);service(receive(1,true,randomUUID()));assert.equal(unit(returnsStock)[0],4);assert.match(sql('set role service_role;'+receive(1,true,randomUUID()),true),/INVENTORY_RETURN_QUANTITY/);check('physical partial receipts are idempotent, bounded by sold quantity, and damaged goods do not restock');
service(refund(2000,'re_'+randomUUID()));assert.equal(sql(`select status from public.orders where id=${q(returns.orderId)};`),'refunded');assert.equal(unit(returnsStock)[0],4);assert.match(sql('set role service_role;'+finalise(returns),true),/CHECKOUT_STATE_CONFLICT/);check('full monetary refund remains separate from receipts and late paid cannot resurrect the refunded order');

const expiryStock=variant('expiry',1),expiry=prepare([expiryStock]);service(`update public.inventory_holds set expires_at=clock_timestamp()+interval '0.5 seconds' where order_id=${q(expiry.orderId)};`);
service('select public.expire_inventory_holds(100);');assert.equal(unit(expiryStock)[1],1);sql('select pg_sleep(0.6);');service('select public.expire_inventory_holds(100);');assert.equal(unit(expiryStock)[1],0);service('select public.expire_inventory_holds(100);');assert.equal(unit(expiryStock)[0],1);assert.match(sql(`set role service_role;select public.find_inventory_checkout_attempt(${q(subject)},${q(expiry.key)},${q(hash(expiry.key))});`,true),/CHECKOUT_RECOVERY_REQUIRED/);check('database-clock expiry releases an unattached attempt once and prevents returning a reusable checkout');

const blade='warehouse:front-blade-24',short='warehouse:front-blade-18',connector='warehouse:connector:'+prefix;
service(`select public.adjust_inventory_unit(${q(blade)},5,${read(`select revision from public.inventory_units where unit_key=${q(blade)};`)},${q(randomUUID())},${q(actor)});select public.adjust_inventory_unit(${q(short)},5,${read(`select revision from public.inventory_units where unit_key=${q(short)};`)},${q(randomUUID())},${q(actor)});`);
sql(`insert into public.wiper_sets(sku,slug,name,driver_length_in,passenger_length_in,price) values(${q(prefix+'-pair')},${q(prefix+'-pair')},'Synthetic pair',24,18,10),(${q(prefix+'-double')},${q(prefix+'-double')},'Synthetic equal pair',24,24,10) on conflict do nothing;`);
service('select public.inventory_seed_wipers();select public.inventory_seed_wipers();');assert.equal(read(`select on_hand from public.inventory_units where unit_key=${q(blade)};`),5);check('catalogue re-import seeds blade-length requirements without overwriting counted stock');
const configure=components=>`select public.configure_inventory_offer('WPFP1824',${json(components)},${q(actor)});`;
const core=[{unit_key:blade,quantity:1},{unit_key:short,quantity:1}];
assert.match(sql(`set role service_role;select public.create_inventory_unit(${q(connector)},'Synthetic connector',0,${q(actor)});`,true),/INVENTORY_BLADE_POLICY/);check('connectors cannot be created as stock units');
const beforeConnectorRejection=counts();assert.match(sql('set role service_role;'+configure([...core,{unit_key:connector,quantity:1}]),true),/INVENTORY_BLADE_POLICY|INVENTORY_COMPONENT/);assert.equal(counts(),beforeConnectorRejection);check('connectors cannot be added to wiper stock requirements');
const equal=prepare([{sku:'WPFP2424'}]);finish(equal);assert.equal(read(`select reserved from public.inventory_units where unit_key=${q(blade)};`),2);service(close(equal));check('two identical blades consume quantity two from the shared length stock');
service(configure(core));const pair=prepare([{sku:'WPFP1824'}]);finish(pair);service(finalise(pair));
assert.equal(read(`select on_hand from public.inventory_units where unit_key=${q(blade)};`),4);assert.equal(read(`select on_hand from public.inventory_units where unit_key=${q(short)};`),4);
service(`select public.receive_inventory_return(${q(pair.orderId)},'WPFP1824',1,true,${q(randomUUID())},${q(actor)});`);assert.equal(read(`select on_hand from public.inventory_units where unit_key=${q(blade)};`),5);check('front pair payment and return use only its frozen blade lengths');
assert.match(sql('set role service_role;'+configure([{unit_key:blade,quantity:1}]),true),/INVENTORY_BLADE_POLICY/);check('a one-unit set substitution cannot bypass the owner two-blade policy');
const noMapping=counts();assert.match(sql('set role service_role;'+draft([{sku:'WPFP9999'}]).query,true),/INVENTORY_NOT_CONFIGURED/);assert.equal(counts(),noMapping);check('unknown wiper stock has no default 999 or invented components');

const rollStock=variant('rollback',1),roll=prepare([rollStock]);finish(roll);
sql("create function public.__b7_failure() returns trigger language plpgsql as $$ begin raise exception 'Synthetic finalisation failure'; end $$;create trigger __b7_failure before update of status on public.orders for each row when(new.status='paid') execute function public.__b7_failure();");
try{assert.match(sql('set role service_role;'+finalise(roll),true),/Synthetic finalisation failure/);assert.deepEqual(unit(rollStock).slice(0,2),[1,1]);assert.equal(sql(`select state from public.inventory_holds where order_id=${q(roll.orderId)};`),'reserved');}
finally{sql('drop trigger __b7_failure on public.orders;drop function public.__b7_failure();');}check('a final paid write failure rolls back stock commit, movements, hold and order state together');

for(const role of ['anon','authenticated']){
  for(const table of ['inventory_units','inventory_offer_components','inventory_holds','inventory_hold_lines','inventory_hold_components','inventory_movements','inventory_commands','inventory_payment_reviews','inventory_refunds'])assert.match(sql(`set role ${role};select * from public.${table} limit 1;`,true),/permission denied/);
  assert.match(sql(`set role ${role};select public.expire_inventory_holds(100);`,true),/permission denied/);assert.match(sql(`set role ${role};select public.inventory_availability(array['WPFP1824']);`,true),/permission denied/);
}check('anonymous and authenticated users cannot read inventory ledgers or invoke maintenance/availability RPC directly');
assert.equal(sql("select count(*) from public.inventory_units u where u.reserved<>(select coalesce(sum(m.reserved_delta),0) from public.inventory_movements m where m.unit_key=u.unit_key);"),'0');
assert.equal(sql("select count(*) from public.inventory_units u where u.on_hand<>(select coalesce(sum(m.on_hand_delta),0) from public.inventory_movements m where m.unit_key=u.unit_key);"),'0');
assert.equal(sql("select count(*) from public.product_variants v join public.inventory_units u on u.variant_id=v.id where v.stock<>u.on_hand-u.reserved;"),'0');check('all synthetic reservations reconcile to the movement ledger and public available-stock projection');
const oldPaid=randomUUID();sql(`insert into public.orders(id,email,subtotal,currency,status,stripe_session_id,stripe_payment_intent_id) values(${q(oldPaid)},'synthetic@example.invalid',10,'nzd','paid',${q('cs_legacy_'+oldPaid)},${q('pi_legacy_'+oldPaid)});`);
const legacy=`select public.finalise_inventory_payment(${q(oldPaid)},${q('cs_legacy_'+oldPaid)},${q('pi_legacy_'+oldPaid)},'nzd',1000,'{"stripe":{"payment_status":"paid"}}');`;
for(let i=0;i<3;i++)assert.equal(JSON.parse(service(legacy)).inventory_state,'legacy');assert.equal(sql(`select count(*) from public.inventory_movements where order_id=${q(oldPaid)};`),'0');check('historical paid orders replay without creating a reservation or deducting stock retroactively');
const pendingBefore=counts();assert.match(sql(fs.readFileSync('supabase/migrations/20261028091805_b7_atomic_inventory.sql','utf8'),true),/INVENTORY_PENDING_RECONCILIATION_REQUIRED/);assert.equal(counts(),pendingBefore);check('migration refuses an environment with unreconciled pending orders before any schema or data change');
fs.writeFileSync(`${out}/isolated-postgres.json`,JSON.stringify({at:new Date().toISOString(),connection,syntheticOnly:true,checks,passed:true},null,2));
