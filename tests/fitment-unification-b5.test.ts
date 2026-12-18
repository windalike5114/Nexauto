import {decodeCartSelection} from '../src/interface/commerce-validation';
import {success} from './helpers/result';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { groupFriendlyApplications, sharedVehicleDetails, selectionApplications, friendlyEngine, knownVehicleDetail, coverageStatus, matchesFitmentPosition, productMatchedMembers, wiperDecision,
  type FriendlyApplication, type WiperEvidence, type FitmentProduct } from '../src/domain/fitment';
import { resultValue } from '../src/interface/result';
import { makeFitmentAccess } from '../src/application/fitment';
import { makeFitmentRepository, mapWiperEvidence } from '../src/infrastructure/fitment';
import { catalogueFitmentProduct, fitmentMessage } from '../src/interface/fitment';
import { createApplicationsHandler } from '../src/interface/vehicle';
import { makeVehicleLookup } from '../src/application/vehicle';
import { fixtureGuard } from './helpers/quota-fixture';
import {validateCatalogueSelections} from "../lib/application/checkout/catalogue-selection";
import { vehicleCartAttributes } from '@/lib/domain/cart';
const app=(id:string,changes:Partial<FriendlyApplication>={}):FriendlyApplication=>({id,seriesId:id,seriesName:'A',powertrainId:id,engine:'1.5L Petrol 4-cyl — NZ1',variantId:id,variantName:'Wagon FWD',bodyStyle:'Wagon',driveType:'FWD',vehicleClass:'Passenger',...changes});
const blade=(changes:Partial<WiperEvidence>={}):WiperEvidence=>({applicationId:'a',configurationId:'c',driverLengthIn:24,passengerLengthIn:16,rearLengthIn:12,frontConnector:'hook',rearConnector:'rear-a',...changes});
const front:FitmentProduct={sku:'WPFP1624',category:'wipers',frontPair:[24,16]};
const variant='00000000-0000-4000-8000-000000000001';
test('B5 A33–34: groups retain members; unknown body/drive cannot establish shared identity',()=>{
  const apps=[app('a'),app('b',{seriesName:'B'}),app('c',{engine:'1.5L Turbo Petrol'}),app('d',{engine:'1.5L Hybrid'}),app('e',{driveType:'AWD'}),app('f',{bodyStyle:'Sedan'})];
  assert.equal(groupFriendlyApplications(apps).length,5);
  for(const field of ['bodyStyle','driveType','engine']) assert.equal(groupFriendlyApplications([app('x',{[field]:'Unknown'}),app('y',{[field]:'Unknown'})]).length,2);
  const duplicated=groupFriendlyApplications([app('a'),app('a'),app('b')]);assert.equal(duplicated[0]?.applications.length,2);
  assert.deepEqual(sharedVehicleDetails([app('a'),app('b',{seriesName:'B',variantName:'Other'})]),{chassis:undefined,engine:app('a').engine,variantName:undefined});
  assert.equal(knownVehicleDetail(' - '),'');assert.equal(knownVehicleDetail('Real'),'Real');assert.equal(friendlyEngine(app('a',{displayEngine:'2.0L',engine:'Other'})),'2.0L');
  assert.equal(friendlyEngine(app('a',{engine:'',variantName:''})), '');
  const missing=[app('a',{bodyStyle:'',engine:'',driveType:'',seriesName:'',variantName:''}),app('b',{bodyStyle:'',engine:'',driveType:'',seriesName:'',variantName:''})];
  assert.notEqual(groupFriendlyApplications(missing)[0]?.name,groupFriendlyApplications(missing)[1]?.name);
});
test('B5 A38: labels may change; saved member IDs constrain restored groups and stale IDs never partially resolve',()=>{
  const apps=[app('a'),app('b')],group=groupFriendlyApplications(apps)[0];assert.ok(group);
  assert.deepEqual(selectionApplications([...apps,app('new')],{variantGroup:group.id,applicationIds:['a','b']}).map(x=>x.id),['a','b']);
  assert.equal(selectionApplications(apps,{applicationIds:['a','deleted']}).length,0);
  assert.equal(selectionApplications(apps,{applicationId:'a',applicationIds:['b']}).length,0);
  assert.equal(selectionApplications(apps,{variantGroup:'retired',applicationIds:['a']}).length,0);
  assert.equal(selectionApplications(apps,{}).length,0);
  assert.equal(selectionApplications(apps,{variantGroup:group.id}).length,2);
  assert.equal(selectionApplications(apps,{applicationId:'a'}).length,1);
  const renamed=apps.map(a=>({...a,engine:'Renamed engine',displayEngine:'Renamed'}));
  assert.equal(selectionApplications(renamed,{variantGroup:group.id}).length,0);
});
test('B5 A35–36: each variant and application must independently cover every requested installation position',()=>{
  const product={sku:'NBP1',variantId:variant,category:'brakes',positions:['Front','Rear']};
  const rows=[{applicationId:'a',variantId:variant,position:'front'},{applicationId:'b',variantId:variant,position:'rear'}];
  assert.deepEqual(productMatchedMembers(['a','b'],product,rows),[]);
  assert.deepEqual(productMatchedMembers(['a'],product,[...rows,{applicationId:'a',variantId:'other',position:'rear'}]),[]);
  assert.deepEqual(productMatchedMembers(['a','b'],product,[...rows,{applicationId:'a',variantId:variant,position:'rear'}]),['a']);
  assert.deepEqual(productMatchedMembers(['a'],product,[{applicationId:'a',variantId:variant,position:'both'}]),['a']);
  assert.equal(matchesFitmentPosition('brakes',['both'],'front'),false);assert.equal(matchesFitmentPosition('brakes',undefined,'both'),false);
  assert.equal(matchesFitmentPosition('filters',undefined,'engine'),true);
  assert.equal(coverageStatus(['a','b'],['a']),'conditional');assert.equal(coverageStatus([],[]),'not-listed');assert.equal(coverageStatus(['a'],['a','a']),'fits');
});
test('B5 A37: complete pairs retain orientation, partial and rear configurations remain independent',()=>{
  assert.equal(wiperDecision(['a'],front,[blade()]).status,'fits');
  assert.equal(wiperDecision(['a'],{...front,frontPair:[16,24]},[blade()]).status,'fits');
  assert.equal(wiperDecision(['a'],front,[blade({passengerLengthIn:null}),blade({driverLengthIn:null})]).status,'not-listed');
  assert.equal(wiperDecision(['a'],front,[blade(),blade({driverLengthIn:16,passengerLengthIn:24})]).status,'conditional');
  assert.equal(wiperDecision(['a'],front,[blade(),blade({rearLengthIn:14})]).status,'fits');
  assert.equal(wiperDecision(['a'],front,[blade(),blade({driverLengthIn:26})]).status,'conditional');
  assert.equal(wiperDecision(['a','b'],front,[blade()]).status,'conditional');
  assert.equal(wiperDecision(['a'],front,[blade({driverLengthIn:0}),blade({passengerLengthIn:NaN})]).status,'not-listed');
  for(const pair of [undefined,[],[0,16],[24],[Infinity,16]])assert.equal(wiperDecision(['a'],{...front,frontPair:pair},[blade()]).status,'not-listed');
  const rear={sku:'WPR12',category:'wipers',rearLength:12};
  assert.equal(wiperDecision(['a'],rear,[blade({driverLengthIn:null,passengerLengthIn:null})]).status,'fits');
  assert.equal(wiperDecision(['a'],rear,[blade({rearLengthIn:null})]).status,'not-listed');
  assert.equal(wiperDecision(['a'],rear,[blade(),blade({rearLengthIn:14})]).status,'conditional');
  assert.equal(wiperDecision(['a'],{...rear,rearLength:0},[blade()]).status,'not-listed');
});
test('B5 connectors follow the selected vehicle and never require customer confirmation',()=>{
  for(const connection of [null,'','Unknown','-','other']){
    const decision=wiperDecision(['a'],front,[blade({frontConnector:connection})]);
    assert.equal(decision.status,'fits');assert.deepEqual(decision.conditions,[]);
  }
  assert.equal(wiperDecision(['a'],front,[blade({frontConnector:null})]).status,'fits');
  const rear={sku:'WPR12',category:'wipers',rearLength:12};
  const rows=[blade(),blade({frontConnector:'other',rearConnector:null})];
  for(const product of [front,rear]){
    const decision=wiperDecision(['a'],product,rows);
    assert.equal(decision.status,'fits');assert.deepEqual(decision.conditions,[]);
  }
  assert.equal(wiperDecision(['a'],rear,[blade({rearConnector:null})]).status,'fits');
  assert.equal(wiperDecision(['a','b'],front,rows).status,'conditional');
  const conflict=wiperDecision(['a'],front,[...rows,blade({driverLengthIn:26})]);
  assert.equal(conflict.status,'conditional');assert.match(conflict.conditions.join(' '),/lengths and positions/);
});
test('B5 application coordinates only the required evidence and propagates storage failure',async()=>{
  let reads=0;const read=makeFitmentAccess({products:async()=>{reads++;return [{applicationId:'a',variantId:variant,position:'front'}];},wipers:async()=>{reads++;return [blade()];}});
  const access=async(...args:Parameters<typeof read>)=>resultValue(await read(...args));
  const brake={sku:'NBP1',variantId:variant,category:'brakes',positions:['Front']};
  assert.equal((await access(['a'],[brake]))[0]?.status,'fits');assert.equal(reads,1);
  assert.equal((await access(['a'],[front]))[0]?.status,'fits');assert.equal(reads,2);
  assert.deepEqual((await access(['a'],[brake,front])).map(d=>d.status),['fits','fits']);assert.equal(reads,4);
  assert.equal((await access([],[brake]))[0]?.status,'not-listed');assert.equal(reads,4);
  assert.deepEqual(await read(Array(501).fill('a'),[brake]),{ok:false,error:{code:'FITMENT_SELECTION_TOO_BROAD'}});
  assert.deepEqual(await makeFitmentAccess({products:async()=>{throw Error('private');},wipers:async()=>[]})(['a'],[brake]),{ok:false,error:{code:'FITMENT_UNAVAILABLE'}});
});
const rawConfiguration=(blades:unknown[])=>({id:variant,configuration_status:'published',wiper_configuration_blades:blades});
test('B5 database mapping preserves every configuration and rejects duplicate blade positions and invalid evidence',()=>{
  const driver={position:'driver',length_in:24,connector_type:null}, passenger={position:'passenger',length_in:'16',connector_type:'hook'};
  const mapped=mapWiperEvidence([{application_id:'a',front_connector:'hook',rear_connector:'rear-a',wiper_configurations:[rawConfiguration([driver,passenger]),rawConfiguration([{position:'rear',length_in:12,connector_type:null}])]}]);
  assert.equal(mapped.length,2);assert.equal(mapped[0]?.frontConnector,'hook');assert.equal(mapped[1]?.driverLengthIn,null);assert.equal(mapped[1]?.rearLengthIn,12);
  assert.equal(mapWiperEvidence([{application_id:'a',front_connector:'hook',rear_connector:'rear-a',wiper_configurations:rawConfiguration([driver,passenger])}]).length,1);
  assert.throws(()=>mapWiperEvidence([{application_id:'a',front_connector:'hook',rear_connector:'rear-a',wiper_configurations:rawConfiguration([driver,driver])}]));
  assert.throws(()=>mapWiperEvidence([{application_id:'a',front_connector:'hook',rear_connector:'rear-a',wiper_configurations:rawConfiguration([{...driver,length_in:0}])}]));
  assert.throws(()=>mapWiperEvidence([{application_id:'a',front_connector:'hook',rear_connector:'rear-a',wiper_configurations:rawConfiguration([{...driver,position:'unknown'}])}]));
});
test('B5 repository uses published scoped HTTP queries and validates responses from the real Supabase SDK',async()=>{
  const urls:string[]=[];
  const client=createClient('http://127.0.0.1:54321','synthetic-key',{global:{fetch:async(input)=>{
    const url=String(input);urls.push(url);
    return new Response(JSON.stringify(url.includes('vehicle_catalog_product_fitments')?[{application_id:'a',product_variant_id:variant,position:'front'}]:[{application_id:'a',front_connector:'hook',rear_connector:'rear-a',wiper_configurations:rawConfiguration([{position:'driver',length_in:24,connector_type:null}])}]),{headers:{'content-type':'application/json'}});
  }}});
  const repository=makeFitmentRepository(()=>client);
  assert.equal((await repository.products(['a']))[0]?.variantId,variant);assert.equal((await repository.wipers(['a']))[0]?.driverLengthIn,24);
  assert.ok(urls.every(url=>url.includes('fitment_status=eq.published')&&url.includes('application_id=in.')));
  assert.match(decodeURIComponent(urls[1]??''),/front_connector,rear_connector/);assert.doesNotMatch(urls[1]??'',/connector_type/);assert.deepEqual(await repository.products([]),[]);assert.deepEqual(await repository.wipers([]),[]);
  await assert.rejects(repository.products(Array(501).fill('a')));
  const broken=makeFitmentRepository(()=>createClient('http://127.0.0.1:54321','synthetic-key',{global:{fetch:async()=>new Response('{"message":"private"}',{status:403,headers:{'content-type':'application/json'}})}}));
  await assert.rejects(broken.products(['a']),/unavailable/);
});
test('B5 interface keeps product units and all four customer-facing outcomes distinct',()=>{
  assert.deepEqual(catalogueFitmentProduct({sku:'WPR12',category:'wipers',attributes:{rear_length:['12"']}}).rearLength,12);
  assert.deepEqual(catalogueFitmentProduct({sku:'WP',category:'wipers',attributes:{driver_length:['24″'],passenger_length:['16″'],supported_connectors:['hook']}}).frontPair,[24,16]);
  assert.deepEqual(catalogueFitmentProduct({sku:'WP',category:'wipers',attributes:{}}).frontPair,[0,0]);
  assert.equal(catalogueFitmentProduct({sku:'NBP',category:'brakes',attributes:{position:['Front']}}).category,'brakes');
  assert.throws(()=>catalogueFitmentProduct({sku:'X',category:'wipers',attributes:{driver_length:24}}));
  assert.equal(fitmentMessage('fits',false,false),'Check vehicle fitment');assert.match(fitmentMessage('fits',true,false),/Checking/);
  assert.match(fitmentMessage('fits',true,true),/^Fits/);assert.match(fitmentMessage('conditional',true,true),/Check configuration/);
  assert.match(fitmentMessage('unavailable',true,true),/could not be checked/);assert.match(fitmentMessage('not-listed',true,true),/No confirmed fitment/);
});
test('B5 server returns authoritative group DTOs with bounded public membership',async()=>{
  const lookup=makeVehicleLookup({makes:async()=>[],models:async()=>[],years:async()=>[],applications:async()=>[app('a'),app('b',{seriesName:'B'})]});
  const response=await createApplicationsHandler(lookup,fixtureGuard(),()=>2026)(new Request('https://shop.test/api/vehicles/applications?makeId=mk_1234567890abcdef1234&modelId=md_1234567890abcdef1234&year=2017'));
  assert.equal(response.status,200);const body=(await response.json()).data;assert.deepEqual(body.groups[0].applicationIds,['a','b']);assert.equal('seriesName' in body.groups[0],false);
});
test('B5 A39: checkout rebuilds conditions, clears forged manual claims and rejects stale group-only snapshots',async()=>{
  const vehicle={makeId:'make',modelId:'model',year:'2017',make:'Toyota',model:'Corolla',variantGroup:'group',applicationIds:['a','b']};
  const item={productId:'wiper_set',variantId:variant,sku:'WPFP1624',name:'test',category:'wiper',qty:1,price:10,attributes:vehicleCartAttributes(vehicle,'fits','forged')};
  const resolved=success(await validateCatalogueSelections([item],{decode:decodeCartSelection,resolve:async()=>({vehicle,applications:[app('a'),app('b')],entries:[{sku:item.sku,status:'conditional',condition:'Check connection'}]})}));
  assert.equal(resolved.get(0)?.attributes.vehicle_fitment_status,'conditional');assert.equal(resolved.get(0)?.attributes.vehicle_fitment_condition,'Check connection');assert.equal(resolved.get(0)?.attributes.vehicle_fitment_application_id,'');
  const manual=success(await validateCatalogueSelections([{...item,attributes:{vehicle_fitment_status:'fits',vehicle_fitment_application_id:'a'}}],{decode:decodeCartSelection,resolve:async()=>{throw Error('Manual SKU needs no selected vehicle');}}));
  assert.equal(manual.get(0)?.attributes.vehicle_fitment_status,'not-listed');assert.equal(manual.get(0)?.attributes.vehicle_fitment_application_id,'');
  await assert.equal((await validateCatalogueSelections([{...item,attributes:{vehicle_selection:7}}],{decode:decodeCartSelection,resolve:async()=>null})).ok,false);
  await assert.equal((await validateCatalogueSelections([{...item,attributes:{vehicle_selection:JSON.stringify({...vehicle,applicationIds:undefined})}}],{decode:decodeCartSelection,resolve:async()=>null})).ok,false);
});
