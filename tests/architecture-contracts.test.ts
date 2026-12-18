import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { checkoutError } from '../src/domain/checkout';
import { inventoryError,type InventoryRepository } from '../src/domain/inventory';
import { makeInventoryManagement } from '../src/application/inventory';
import { makeProductDetailReader } from '../src/application/product-detail';
import { makeProductVehicleView } from '../src/interface/product-detail';
import { makeCheckoutAttemptRepository } from '../src/infrastructure/checkout';
import { makeResolveVehicleSelection,makeStoredVehicleReader } from '../src/application/vehicle-selection';
import { makeOpsMonitor } from '../src/application/ops';
import type { VehicleContext } from '../src/domain/vehicle';
import { makeReadCatalogue } from '../src/application/catalogue';
import { makeCataloguePageReader,parseCatalogueRequest,createCataloguePageHandler } from '../src/interface/catalogue';
import type { CatalogueEntry } from '../src/domain/catalogue';
import { fixtureGuard } from './helpers/quota-fixture';

const vehicle:VehicleContext={makeId:'make',modelId:'model',year:'2017',make:'TOYOTA',model:'Corolla',applicationId:'app',chassis:'NZE161',engine:'1.5L'};

test('strict architecture: domain errors contain explicit safe codes only',()=>{
  for(const code of ['CHECKOUT_CONFLICT','CHECKOUT_RECOVERY_REQUIRED','INVENTORY_UNAVAILABLE','INVENTORY_NOT_CONFIGURED'])assert.deepEqual(checkoutError(Error(code)),{code});
  assert.deepEqual(checkoutError({private:'secret'}),{code:'CHECKOUT_UNAVAILABLE'});
  for(const code of ['INVENTORY_STALE','INVENTORY_BELOW_RESERVED','INVENTORY_UNAVAILABLE','INVENTORY_CONFLICT'])assert.deepEqual(inventoryError(Error(code)),{code});
  assert.deepEqual(inventoryError(Error('INVENTORY_RETURN_QUANTITY')),{code:'INVENTORY_INVALID'});
  assert.deepEqual(inventoryError('private details'),{code:'INVENTORY_STORAGE_UNAVAILABLE'});
});

test('strict architecture: inventory technical failures return Result without leaking or mutating another operation',async()=>{
  const mutations:string[]=[];
  const repository:InventoryRepository={
    availability:async()=>({}),adjust:async()=>{throw Error('INVENTORY_STALE');},
    receive:async()=>{throw Error('database connection private detail');},fulfil:async()=>{mutations.push('fulfil');},
    create:async()=>{},configure:async()=>{},expire:async()=>0,refund:async()=>{},
  };
  const manage=makeInventoryManagement(repository,async()=>'trusted-operator');
  assert.deepEqual(await manage.adjust({unitKey:'u',onHand:5,revision:0,reference:'r'}),{ok:false,error:{code:'INVENTORY_STALE'}});
  const result=await manage.receive({orderId:'o',sku:'s',quantity:1,restockable:false,reference:'r'});
  assert.deepEqual(result,{ok:false,error:{code:'INVENTORY_STORAGE_UNAVAILABLE'}});
  assert.equal(mutations.length,0);
});

test('strict architecture: product context is injected and a manual-SKU page performs no fitment lookup',async()=>{
  let calls=0;
  const read=makeProductDetailReader({vehicle:async()=>null,compatibility:async()=>{calls++;return {status:'fits'};}});
  assert.deepEqual(await read('NBP1200'),{ok:true,value:{vehicle:null,compatibility:null}});
  assert.equal(calls,0);
  const view=await makeProductVehicleView(read)('NBP1200');
  assert.equal(view.vehicleFitmentStatus,'not-selected');assert.equal(view.vehicleLabel,'');
});

test('strict architecture: selected product conditions and labels survive the presentation boundary',async()=>{
  const read=makeProductDetailReader({vehicle:async()=>vehicle,compatibility:async(sku,selection)=>{
    assert.equal(sku,'NBP1200');assert.equal(selection,vehicle);return {status:'conditional',condition:'Check axle'};
  }});
  const view=await makeProductVehicleView(read)('NBP1200');
  assert.equal(view.vehicleFitmentStatus,'conditional');assert.equal(view.vehicleFitmentCondition,'Check axle');
  assert.equal(view.vehicleLabel,'2017 TOYOTA Corolla');assert.equal(view.vehicleDetail,'NZE161 · 1.5L');
  const unavailable=await makeProductVehicleView(makeProductDetailReader({vehicle:async()=>vehicle,compatibility:async()=>{throw Error('private SQL');}}))('NBP1200');
  assert.equal(unavailable.vehicle,vehicle);assert.equal(unavailable.vehicleFitmentStatus,'unavailable');
  const failed=await makeProductVehicleView(makeProductDetailReader({vehicle:async()=>{throw Error('cookie unavailable');},compatibility:async()=>({status:'fits'})}))('NBP1200');
  assert.equal(failed.vehicle,null);assert.equal(failed.vehicleFitmentStatus,'unavailable');
  assert.doesNotMatch(JSON.stringify(unavailable),/private SQL/);
});

test('strict architecture: checkout repository can be replaced using an injected real SDK transport',async()=>{
  const calls:string[]=[];
  const row={order_id:'11111111-1111-4111-8111-111111111111',order_number:null,payment_json:'{}',created_at:'2026-10-28T00:00:00.000Z',session_id:null,checkout_url:null};
  const client=createClient('http://127.0.0.1:54321','synthetic',{global:{fetch:async input=>{
    calls.push(String(input).split('/').at(-1)??'');return Response.json(row);
  }}});
  const repository=makeCheckoutAttemptRepository(()=>client),identity={subjectHash:'a'.repeat(64),requestKey:'r',requestHash:'b'.repeat(64)};
  assert.equal((await repository.find(identity))?.orderId,row.order_id);
  assert.equal((await repository.prepare(identity,{orderJson:'{}',itemsJson:'[]',vehicleJson:null,paymentJson:'{}'})).orderId,row.order_id);
  await repository.finish(identity,row.order_id,{sessionId:'cs_synthetic',checkoutUrl:'https://example.invalid'});
  assert.deepEqual(calls,['find_inventory_checkout_attempt','prepare_checkout_attempt','finish_inventory_checkout_attempt']);
  const broken=createClient('http://127.0.0.1:54321','synthetic',{global:{fetch:async()=>Response.json({message:'private database detail'},{status:400})}});
  await assert.rejects(makeCheckoutAttemptRepository(()=>broken).find(identity),/Checkout storage unavailable/);
});

test('strict architecture: vehicle and monitor failures are explicit Result values',async()=>{
  const selection=makeResolveVehicleSelection({applications:async()=>{throw Error('secret');},makes:async()=>[],models:async()=>[]});
  assert.deepEqual(await selection(vehicle),{ok:false,error:{code:'VEHICLE_SELECTION_UNAVAILABLE'}});
  const state=await makeStoredVehicleReader({read:async()=>'saved',parse:()=>vehicle,resolve:async()=>{throw Error('secret');}})();
  assert.deepEqual(state,{ok:false,error:{code:'VEHICLE_CONTEXT_UNAVAILABLE',savedVehicle:vehicle}});
  const monitor=makeOpsMonitor({now:()=>0,snapshot:async()=>({staleQuota:0,stuckWebhooks:0,stuckEmails:0,waitingLocks:0}),probe:async()=>200,claim:async()=>null,finish:async()=>{},send:async()=>{throw Error('private provider');}});
  assert.deepEqual(await monitor(true),{ok:true,value:'already-recorded'});
  const failed=makeOpsMonitor({now:()=>0,snapshot:async()=>{throw Error('database');},probe:async()=>200,claim:async()=>null,finish:async()=>{},send:async()=>{throw Error('private provider');}});
  assert.deepEqual(await failed(false),{ok:false,error:{code:'OPS_UNAVAILABLE'}});
});

test('new catalogue reader injects sources, returns Result and removes unverified fit labels',async()=>{
  const entry:CatalogueEntry={id:'private',sku:'NBL0001',name:'Synthetic bulb',category:'bulbs',price:10,image:'/item.png',href:'/bulbs/NBL0001',purchasable:true,attributes:{},status:'fits',condition:'old'};
  let matches=0;
  const manual=makeReadCatalogue({entries:async()=>[entry],vehicle:async()=>null,match:async()=>{matches++;return [];}});
  assert.equal((await manual()).ok,true);assert.equal(matches,0);
  const selected=makeReadCatalogue({entries:async()=>[entry],vehicle:async()=>vehicle,match:async entries=>{matches++;return entries;}});
  const verified=await selected();assert.equal(verified.ok&&verified.value.entries[0]?.status,'fits');assert.equal(matches,1);
  const failedFitment=makeReadCatalogue({entries:async()=>[entry],vehicle:async()=>vehicle,match:async()=>{throw Error('private SQL');}});
  const safe=await failedFitment();assert.equal(safe.ok&&safe.value.isFitmentUnavailable,true);
  assert.equal(safe.ok&&safe.value.entries[0]?.status,undefined);
  assert.equal(safe.ok&&safe.value.entries[0]?.condition,undefined);
  const page=await makeCataloguePageReader(failedFitment)(parseCatalogueRequest({fit:true}));
  assert.equal(page.ok&&page.value.items.length,0);assert.match(page.ok?page.value.error:'',/fitment could not be checked/);
  const manualPage=await makeCataloguePageReader(manual)(parseCatalogueRequest({fit:true}));
  assert.equal(manualPage.ok&&manualPage.value.items.length,1);
  assert.doesNotMatch(JSON.stringify(page),/private SQL/);
});

test('new catalogue technical failures map to a safe unavailable Result and HTTP 503',async()=>{
  const read=makeCataloguePageReader(makeReadCatalogue({entries:async()=>{throw Error('private SQL');},vehicle:async()=>null,match:async()=>[]}));
  assert.deepEqual(await read(parseCatalogueRequest({})),{ok:false,error:{code:'CATALOGUE_UNAVAILABLE'}});
  const response=await createCataloguePageHandler({read,vehicle:async()=>null,guard:fixtureGuard()})(new Request('https://shop.test/api/catalogue/page',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}));
  assert.equal(response.status,503);assert.doesNotMatch(await response.text(),/private SQL/);
});
