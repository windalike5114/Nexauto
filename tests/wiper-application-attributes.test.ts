import test from 'node:test';
import assert from 'node:assert/strict';
import { isBladeStockUnit, validWiperStockOffer, type InventoryRepository } from '../src/domain/inventory';
import { makeInventoryManagement } from '../src/application/inventory';
import { inventoryNewUnit, inventoryOffer, parseInventoryOfferForm } from '../src/interface/inventory';
import { mapWiperEvidence } from '../src/infrastructure/fitment';
import { parseAdminWrite } from '../src/interface/admin-write';

const front18={unitKey:'warehouse:front-blade-18',quantity:1};
const front24={unitKey:'warehouse:front-blade-24',quantity:1};
const connector={unitKey:'warehouse:connector:hook',quantity:1};
const actor='11111111-1111-4111-8111-111111111111';

test('wiper offers contain only the exact front or rear blade quantities; connectors are not stock',()=>{
  for(const key of ['warehouse:front-blade-18','warehouse:rear-blade-8']) assert.equal(isBladeStockUnit(key),true);
  for(const key of [connector.unitKey,'warehouse:front-blade-0','variant:abc']) assert.equal(isBladeStockUnit(key),false);
  assert.equal(validWiperStockOffer({sku:'WPFP1824',components:[front18,front24]}),true);
  assert.equal(validWiperStockOffer({sku:'WPFP2424',components:[{...front24,quantity:2}]}),true);
  assert.equal(validWiperStockOffer({sku:'WPFP2424',components:[front24,front24]}),true);
  assert.equal(validWiperStockOffer({sku:'WPR8',components:[{unitKey:'warehouse:rear-blade-8',quantity:1}]}),true);
  assert.equal(validWiperStockOffer({sku:'OTHER',components:[]}),false);
  for(const components of [[],[front18],[front18,front24,connector],[front18,{...front24,quantity:2}],
    [front18,{...front24,quantity:0}],[front18,{...front24,quantity:NaN}],[front18,{...front24,quantity:0.5}],
    [front18,{unitKey:'warehouse:rear-blade-24',quantity:1}]]){
    assert.equal(validWiperStockOffer({sku:'WPFP1824',components}),false);
  }
});

test('inventory boundary rejects connector stock and forged extra components',()=>{
  assert.throws(()=>inventoryNewUnit.parse({unitKey:connector.unitKey,label:'Hook',onHand:999}));
  assert.throws(()=>inventoryOffer.parse({sku:'WPFP1824',components:[front18,front24,connector]}));
  const form=new FormData();
  for(const [key,value] of Object.entries({sku:'WPFP1824',unit1:front18.unitKey,quantity1:'1',unit2:front24.unitKey,quantity2:'1',unit3:connector.unitKey,quantity3:'1'}))form.set(key,value);
  assert.throws(()=>parseInventoryOfferForm(form));
});

test('application rejects connector inventory commands even when the caller bypasses HTTP validation',async()=>{
  let writes=0;
  const write=async()=>{writes++;};
  const repository:InventoryRepository={availability:async()=>({}),adjust:write,receive:write,fulfil:write,create:write,configure:write,expire:async()=>0,refund:write};
  const management=makeInventoryManagement(repository,async()=>actor);
  const rejected=[await management.create({unitKey:connector.unitKey,label:'Hook',onHand:1}),
    await management.adjust({unitKey:connector.unitKey,onHand:1,revision:0,reference:'test'}),
    await management.configure({sku:'WPFP1824',components:[front18,front24,connector]})];
  for(const result of rejected)assert.deepEqual(result,{ok:false,error:{code:'INVENTORY_INVALID'}});
  assert.equal(writes,0);
  assert.equal((await management.configure({sku:'WPFP1824',components:[front18,front24]})).ok,true);
  assert.equal((await management.create({unitKey:front18.unitKey,label:'Blade',onHand:1})).ok,true);
  assert.equal(writes,2);
});

test('front and rear connectors belong to each application-to-wiper mapping',()=>{
  const configuration={id:actor,configuration_status:'published',wiper_configuration_blades:[{position:'driver',length_in:24,connector_type:'legacy-driver'},{position:'passenger',length_in:18,connector_type:'legacy-passenger'},{position:'rear',length_in:12,connector_type:'legacy-rear'}]};
  const row={application_id:'a',front_connector:'front-a',rear_connector:'rear-a',wiper_configurations:configuration};
  const mapped=mapWiperEvidence([row]);
  const other={...row,front_connector:'front-b',rear_connector:'rear-b',wiper_configurations:{...configuration,id:'22222222-2222-4222-8222-222222222222'}};
  assert.deepEqual(mapWiperEvidence([row,other]).map(fit=>[fit.applicationId,fit.frontConnector,fit.rearConnector]),[['a','front-a','rear-a'],['a','front-b','rear-b']]);
  assert.deepEqual(mapped[0],{applicationId:'a',configurationId:actor,driverLengthIn:24,passengerLengthIn:18,rearLengthIn:12,frontConnector:'front-a',rearConnector:'rear-a'});
  const absent=mapWiperEvidence([{...row,front_connector:null,rear_connector:null}]);
  assert.equal(absent[0]?.frontConnector,null);assert.equal(absent[0]?.rearConnector,null);
  assert.throws(()=>mapWiperEvidence([{...row,front_connector:'',rear_connector:null}]));
});

test('fulfilment edits cannot write application connector attributes or old position-specific fields',()=>{
  const form=new FormData();
  for(const [key,value] of Object.entries({fulfillmentId:actor,status:'packed',adminNote:'Ready',driverConnector:'forged',passengerConnector:'forged',rearConnector:'forged',front_connector:'forged'}))form.set(key,value);
  assert.deepEqual(parseAdminWrite('fulfilment',form),{kind:'fulfilment',id:actor,status:'packed',adminNote:'Ready'});
});
