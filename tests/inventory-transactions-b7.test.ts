import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { aggregateInventoryDemand,inventoryAvailability,type InventoryRepository } from '../src/domain/inventory';
import { makeInventoryManagement } from '../src/application/inventory';
import { inventoryAdjustment,inventoryReturn,inventoryOffer,inventoryNewUnit,parseInventoryOfferForm,parseInventoryAdjustmentForm,parseInventoryReturnForm,parseInventoryRefund,makeInventoryRefundHandler,makeInventoryExpiryHandler } from '../src/interface/inventory';
import { makeInventoryRepository,makeInventoryPaymentRepository } from '../src/infrastructure/inventory';
import { makeDurableCheckout } from '../src/application/checkout';
const actor='11111111-1111-4111-8111-111111111111',orderId='22222222-2222-4222-8222-222222222222';
test('B7 split vehicle rows and shared components aggregate to one sorted stock demand',()=>{
  const components=[{sku:'PAIR',unitKey:'blade24',quantity:2},{sku:'OTHER',unitKey:'blade24',quantity:1},{sku:'OTHER',unitKey:'blade18',quantity:1}];
  assert.deepEqual(aggregateInventoryDemand([{sku:'PAIR',quantity:1},{sku:'PAIR',quantity:2},{sku:'OTHER',quantity:1}],components),[{unitKey:'blade18',quantity:1},{unitKey:'blade24',quantity:7}]);
  for(const quantity of [0,-1,1.5,Number.MAX_SAFE_INTEGER])assert.throws(()=>aggregateInventoryDemand([{sku:'PAIR',quantity}],components));
  assert.throws(()=>aggregateInventoryDemand([{sku:'missing',quantity:1}],components),/NOT_CONFIGURED/);
  assert.throws(()=>aggregateInventoryDemand([{sku:'PAIR',quantity:1}],[{sku:'PAIR',unitKey:'x',quantity:0}]),/QUANTITY/);
});
test('B7 availability requires all components, counts equal blades twice and never invents stock',()=>{
  const units=[{key:'blade',label:'Blade',onHand:5,reserved:2,revision:1,enabled:true}];
  assert.equal(inventoryAvailability([{sku:'PAIR',unitKey:'blade',quantity:2}],units),1);
  assert.equal(inventoryAvailability([],units),0);
  for(const unitKey of ['unknown','blade'])assert.equal(inventoryAvailability([{sku:'PAIR',unitKey,quantity:1}],[{...units[0]!,enabled:false}]),0);
  assert.equal(inventoryAvailability([{sku:'PAIR',unitKey:'blade',quantity:0}],units),0);
});
test('B7 stock changes, receipts and manual fulfilment authorize before repository mutation',async()=>{
  const calls:string[]=[];const repo:InventoryRepository={availability:async()=>({}),adjust:async(_,user)=>{calls.push(user);},receive:async(_,user)=>{calls.push(user);},fulfil:async(_,user)=>{calls.push(user);},create:async(_,user)=>{calls.push(user);},configure:async(_,user)=>{calls.push(user);},expire:async()=>0,refund:async()=>{}};
  const input={unitKey:'u',onHand:5,revision:1,reference:'request'},receipt={orderId,sku:'SKU',quantity:1,restockable:false,reference:'return'};
  for(const allowed of [false,true]){
    const management=makeInventoryManagement(repo,async()=>{if(!allowed)throw Error('forbidden');return actor;});
    const actions=[()=>management.adjust(input),()=>management.receive(receipt),()=>management.fulfil(orderId),()=>management.create({unitKey:'warehouse:front-blade-18',label:'Blade',onHand:0}),()=>management.configure({sku:'WPFP1824',components:[{unitKey:'warehouse:front-blade-18',quantity:1},{unitKey:'warehouse:front-blade-24',quantity:1}]})];
    for(const action of actions){const result=await action();if(allowed)assert.equal(result.ok,true);else assert.deepEqual(result,{ok:false,error:{code:'INVENTORY_FORBIDDEN'}});}
    assert.equal(calls.length,allowed?5:0);
  }
});
test('B7 input boundaries require counted quantities, stable references and inspected returns',()=>{
  assert.throws(()=>inventoryAdjustment.parse({unitKey:'x',onHand:-1,revision:1,reference:'request'}));
  assert.throws(()=>inventoryAdjustment.parse({unitKey:'x',onHand:1,reference:'request'}));
  assert.throws(()=>inventoryReturn.parse({orderId,sku:'A',quantity:0,restockable:true,reference:'r'}));
  assert.throws(()=>inventoryOffer.parse({sku:'ANY',components:[]}));
  assert.throws(()=>inventoryNewUnit.parse({unitKey:'variant:x',label:'A',onHand:999}));
  const form=new FormData();for(const [key,value] of Object.entries({unitKey:'warehouse:front-blade-24',onHand:'5',revision:'2',reference:'request',orderId,sku:'WPFP2424',quantity:'1',unit1:'warehouse:front-blade-24',quantity1:'2'}))form.set(key,value);
  assert.equal(parseInventoryAdjustmentForm(form).onHand,5);assert.equal(parseInventoryReturnForm(form).restockable,false);
  assert.deepEqual(parseInventoryOfferForm(form).components,[{unitKey:'warehouse:front-blade-24',quantity:2}]);
});
test('B7 only successful refund facts reach the ledger, separately from physical receipts',async()=>{
  const fact={id:'re_synthetic',object:'refund',payment_intent:'pi_synthetic',currency:'nzd',amount:500,status:'pending'};
  assert.equal(parseInventoryRefund(fact),null);assert.throws(()=>parseInventoryRefund({...fact,amount:-1}));
  const calls:unknown[]=[];const handler=makeInventoryRefundHandler({refund:async value=>{calls.push(value);}});
  await handler(fact);assert.equal(calls.length,0);await handler({...fact,status:'succeeded'});assert.equal(calls.length,1);
  assert.deepEqual(calls[0],{refundId:'re_synthetic',intentId:'pi_synthetic',currency:'nzd',amountMinor:500});
});
test('B7 expiry maintenance rejects unsigned or widened requests before bounded work',async()=>{
  const limits:number[]=[];const handler=makeInventoryExpiryHandler({authorize:header=>header==='Bearer synthetic'?200:401,expire:async limit=>{limits.push(limit);return 2;}});
  assert.equal((await handler(new Request('https://shop.test/api/internal/inventory/expire'))).status,401);
  assert.equal((await handler(new Request('https://shop.test/api/internal/inventory/expire?limit=10000',{headers:{authorization:'Bearer synthetic'}}))).status,400);assert.equal(limits.length,0);
  const response=await handler(new Request('https://shop.test/api/internal/inventory/expire',{headers:{authorization:'Bearer synthetic'}}));assert.equal(response.status,200);assert.deepEqual(await response.json(),{expired:2});assert.deepEqual(limits,[100]);
  const failed=makeInventoryExpiryHandler({authorize:()=>200,expire:async()=>{throw Error('private');}});assert.equal((await failed(new Request('https://shop.test'))).status,503);
});
test('B7 actual SDK transport uses only bounded RPC and validates payment outcomes',async()=>{
  const requests:Array<{name:string;body:Record<string,unknown>}>=[];let invalid=false;
  const client=createClient('http://127.0.0.1:54321','synthetic',{global:{fetch:async(input,init)=>{
    const name=String(input).split('/').at(-1)!;requests.push({name,body:JSON.parse(String(init?.body))});
    const data=name==='inventory_availability'?{PAIR:2}:name==='expire_inventory_holds'?1:name==='finalise_inventory_payment'?{order_number:null,inventory_state:invalid?'bad':'review'}:null;
    return Response.json(data);
  }}});
  const repo=makeInventoryRepository(()=>client);assert.deepEqual(await repo.availability(['PAIR']),{PAIR:2});
  await repo.adjust({unitKey:'unit',onHand:2,revision:1,reference:'r'},actor);await repo.receive({orderId,sku:'PAIR',quantity:1,restockable:true,reference:'r'},actor);await repo.fulfil(orderId,actor);
  await repo.create({unitKey:'warehouse:blade',label:'Blade',onHand:2},actor);await repo.configure({sku:'WPFP1824',components:[{unitKey:'unit',quantity:2}]},actor);assert.equal(await repo.expire(100),1);await repo.refund({refundId:'re',intentId:'pi',currency:'nzd',amountMinor:10});
  const payments=makeInventoryPaymentRepository(()=>client),input={orderId,sessionId:'cs',intentId:'pi',currency:'nzd',amountMinor:10,patch:{}};
  assert.equal((await payments.finalise(input)).inventory_state,'review');invalid=true;await assert.rejects(payments.finalise(input));await payments.close({orderId,sessionId:'cs',intentId:null,reason:'expired'});
  assert.ok(requests.every(request=>request.name));assert.equal(requests.find(request=>request.name==='configure_inventory_offer')?.body.p_actor,actor);
  const broken=createClient('http://127.0.0.1:54321','synthetic',{global:{fetch:async()=>Response.json({message:'private database detail'},{status:400})}});
  await assert.rejects(makeInventoryRepository(()=>broken).availability(['A']),/Inventory storage unavailable/);
  await assert.rejects(makeInventoryPaymentRepository(()=>broken).finalise(input),/storage unavailable/);
  await assert.rejects(makeInventoryPaymentRepository(()=>broken).close({orderId,sessionId:'cs',intentId:null,reason:'failed'}),/close unavailable/);
});
test('B7 provider expiry remains tied to the original durable attempt across delayed retries',async()=>{
  const createdAt=1000000,expiries:number[]=[];
  const attempt={orderId,orderNumber:null,paymentJson:'{}',createdAt,sessionId:null,checkoutUrl:null};
  const repository={find:async()=>attempt,prepare:async()=>attempt,finish:async()=>{}};
  const checkout=makeDurableCheckout({repository,now:()=>createdAt+22*3600000,pay:async(_json,_id,_number,expiry)=>{expiries.push(expiry);return {sessionId:'cs',checkoutUrl:'https://example.test'};}});
  const identity={subjectHash:'a'.repeat(64),requestKey:'r',requestHash:'b'.repeat(64)};await checkout(identity,async()=>{throw Error('must reuse');});await checkout(identity,async()=>{throw Error('must reuse');});
  assert.deepEqual(expiries,[Math.floor(createdAt/1000)+86400,Math.floor(createdAt/1000)+86400]);
});
