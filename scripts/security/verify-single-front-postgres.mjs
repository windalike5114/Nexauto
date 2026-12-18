import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {randomUUID,createHash} from 'node:crypto';

const out=path.resolve('outputs/single-front-wiper-final-check-20261108');
const binary=path.resolve('outputs/b3-security-20261028/runtime/pgsql/bin/psql.exe');
const args=['-X','-q','-h','127.0.0.1','-p','55437','-U','postgres','-d','nexauto_single_front_20261108','-v','ON_ERROR_STOP=1','-At'];
const quote=value=>"'"+String(value).replaceAll("'","''")+"'";
const json=value=>quote(JSON.stringify(value))+'::jsonb';
const uuid=randomUUID(),actor=randomUUID(),subject=createHash('sha256').update(uuid).digest('hex');
function sql(query){
  const result=spawnSync(binary,args,{input:query,encoding:'utf8',windowsHide:true,timeout:30000});
  assert.ifError(result.error);assert.equal(result.status,0,result.stderr);
  return result.stdout.trim();
}
assert.deepEqual(JSON.parse(sql("select json_build_object('host',inet_server_addr(),'port',inet_server_port(),'database',current_database());")),
  {host:'127.0.0.1',port:55437,database:'nexauto_single_front_20261108'});
const key='warehouse:front-blade-24';
const item={product_id:null,variant_id:null,wiper_set_id:uuid,sku:'WPFP0024',product_name:'Single blade',qty:1,unit_price:27,
  line_subtotal:27,line_discount:0,line_total:27,source_line_key:'one',attributes:{logical_product_id:'wiper_set',logical_variant_id:uuid,finalisation_line_key:'one',driver_length:'24"',front_blade_count:1},vehicle_snapshot:{},product_snapshot:{}};
const order={email:'single@example.invalid',customer_name:'Synthetic',shipping_address:{},items_snapshot:{items:[{...item,product_id:'wiper_set',variant_id:uuid}]},
  checkout_version:'single-front-test',pricing_version:'single-front-test',pricing_snapshot:{},reward_state:{},subtotal:27,currency:'nzd',status:'pending'};
const script=`begin;
insert into public.wiper_sets(id,sku,slug,name,set_type,driver_length_in,passenger_length_in,price,compare_at_price,active,visibility_status,content_status,commerce_status,checkout_enabled)
values(${quote(uuid)},'WPFP0024',${quote(uuid)},'One blade','front_single',24,null,27,45,true,'public','approved','active',true);
select public.adjust_inventory_unit('${key}',5,(select revision from inventory_units where unit_key='${key}'),${quote(uuid)},${quote(actor)});
select public.configure_inventory_offer('WPFP0024','[{"unit_key":"${key}","quantity":1}]',${quote(actor)});
do $$ begin
  begin perform public.configure_inventory_offer('WPFP0024','[{"unit_key":"${key}","quantity":2}]',${quote(actor)});
    raise exception 'Expected two-blade rejection'; exception when others then if sqlerrm not like '%INVENTORY_BLADE_POLICY%' then raise; end if; end;
end $$;
create temporary table single_test_order as select public.prepare_checkout_attempt(${quote(subject)},${quote(uuid)},${quote(subject)},${json(order)},${json([item])},null,'{}') data;
select public.finish_inventory_checkout_attempt(${quote(subject)},${quote(uuid)},${quote(subject)},(select (data->>'order_id')::uuid from single_test_order),'cs_single','https://checkout.stripe.test/synthetic');
do $$ begin
  if (select reserved from inventory_units where unit_key='${key}')<>1 then raise exception 'Single must reserve one blade'; end if;
end $$;
select public.finalise_inventory_payment((select (data->>'order_id')::uuid from single_test_order),'cs_single','pi_single','nzd',2700,'{"stripe":{"payment_status":"paid"}}');
select public.finalise_inventory_payment((select (data->>'order_id')::uuid from single_test_order),'cs_single','pi_single','nzd',2700,'{"stripe":{"payment_status":"paid"}}');
do $$ begin
  if (select on_hand from inventory_units where unit_key='${key}')<>4 or (select reserved from inventory_units where unit_key='${key}')<>0 then raise exception 'Single payment must deduct exactly one'; end if;
  if (select count(*) from inventory_movements where order_id=(select (data->>'order_id')::uuid from single_test_order) and kind='commit')<>1 then raise exception 'Duplicate stock commit'; end if;
  if (select count(*) from order_wiper_fulfillment where order_id=(select (data->>'order_id')::uuid from single_test_order))<>1
    or not exists(select 1 from order_wiper_fulfillment where order_id=(select (data->>'order_id')::uuid from single_test_order)
      and wiper_set_id=${quote(uuid)} and driver_length_in=24 and passenger_length_in is null) then raise exception 'Single fulfilment snapshot missing'; end if;
end $$;
select public.receive_inventory_return((select (data->>'order_id')::uuid from single_test_order),'WPFP0024',1,true,${quote(randomUUID())},${quote(actor)});
do $$ begin if (select on_hand from inventory_units where unit_key='${key}')<>5 then raise exception 'Return must restore one blade'; end if; end $$;
select 'SINGLE_FRONT_DATABASE_FLOW_PASSED';
rollback;`;
const output=sql(script);
assert.match(output,/SINGLE_FRONT_DATABASE_FLOW_PASSED/);
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,'single-front-postgres.json'),JSON.stringify({checkedAt:new Date().toISOString(),
  database:'127.0.0.1:55437/nexauto_single_front_20261108',syntheticOnly:true,rolledBack:true,
  checks:['single row accepts null passenger','two-blade mapping rejected','reservation consumes one','paid webhook consumes one',
    'replayed payment does not deduct twice','fulfilment stores one front length and null passenger','return restores one'],passed:true},null,2));
console.log('Single-front reservation, payment replay and return passed in isolated Postgres.');
