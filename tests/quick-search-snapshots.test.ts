import test from 'node:test';
import assert from 'node:assert/strict';
import {z} from 'zod';
import type {VehicleApplication,VehicleContext,VehicleRepository} from '../src/domain/vehicle';
import {groupFriendlyApplications} from '../src/domain/fitment';
import {makeResolveVehicleSelection,makeStoredVehicleReader} from '../src/application/vehicle-selection';
import {encodeVehicleContextCookie,parseEncodedVehicleContext,parseVehicleContext} from '../src/interface/vehicle-context';
import {makeVehicleLookupClient,restoreVehicleContext} from '../src/interface/vehicle-client';
import {decodeCartSelection} from '../src/interface/commerce-validation';
import {encodeMemberSnapshot,decodeMemberSnapshot} from '../src/interface/vehicle-context/member-snapshot';
const make='mk_'+'a'.repeat(20),model='md_'+'b'.repeat(20);
const application=(index:number):VehicleApplication=>({id:'ap_'+index.toString(16).padStart(20,'0'),seriesId:'s'+index,seriesName:'FK'+index,
  powertrainId:'p'+index,engine:'1.8L Petrol — R18Z'+index,displayEngine:'1.8L Petrol',variantId:'hatch',variantName:'Hatchback FWD',bodyStyle:'Hatchback',driveType:'FWD',vehicleClass:'Passenger'});
const first=application(1),second=application(2),newMember=application(3),rows=[first,second];
const group=groupFriendlyApplications(rows)[0];assert.ok(group);
const vehicle:VehicleContext={makeId:make,modelId:model,year:'2015',make:'HONDA',model:'CIVIC',variantGroup:group.id,
  applicationIds:rows.map(app=>app.id),versionLabel:group.name};
const repository=(applications:VehicleApplication[]):Pick<VehicleRepository,'makes'|'models'|'applications'>=>({
  makes:async()=>[{id:make,name:'HONDA'}],models:async()=>[{id:model,name:'CIVIC',modelIds:[model],aliases:[]}],applications:async()=>applications});

test('compact cookies retain every selected member for large quick versions and accept legacy exact cookies',()=>{
  const ids=Array.from({length:100},(_,i)=>application(i+1).id);
  const context={...vehicle,applicationIds:ids};
  const encoded=encodeVehicleContextCookie(context);assert.ok(encoded);assert(encoded.length<3800);
  const restored=parseEncodedVehicleContext(encoded);assert.deepEqual(restored?.applicationIds,ids);
  assert.equal(restored?.applicationId,undefined);assert.equal(restored?.variantGroup,group.id);
  const exact={...vehicle,variantGroup:undefined,applicationId:first.id,applicationIds:[first.id]};
  assert.equal(parseEncodedVehicleContext(encodeURIComponent(JSON.stringify(exact)))?.applicationId,first.id);
  assert.equal(encodeVehicleContextCookie({...vehicle,applicationIds:[]}),null);
  assert.ok(parseVehicleContext(JSON.stringify({...vehicle,applicationIds:Array.from({length:300},(_,i)=>application(i+1).id)})));
});

test('malformed, conflicting and duplicate compact membership snapshots are rejected intact',()=>{
  const encoded=encodeVehicleContextCookie(vehicle);assert.ok(encoded);
  const packed=z.record(z.string(),z.unknown()).parse(JSON.parse(decodeURIComponent(encoded)));
  for(const change of [{memberSnapshot:'bad$'},{memberSnapshot:'AAAA'},{memberSnapshot:'-'},{memberSnapshot:''},
    {applicationIds:[first.id]},{applicationId:first.id},{memberSnapshot:encodeMemberSnapshot([first.id,first.id])}])
    assert.equal(parseEncodedVehicleContext(encodeURIComponent(JSON.stringify({...packed,...change}))),null);
  for(const value of [null,'','-','AAAA','a'.repeat(6668)])assert.equal(decodeMemberSnapshot(value),null);
  assert.equal(encodeMemberSnapshot([]),null);assert.equal(encodeMemberSnapshot(['legacy']),null);
  assert.equal(encodeMemberSnapshot(Array.from({length:501},()=>first.id)),null);
  assert.equal(decodeCartSelection(JSON.stringify({...vehicle,applicationIds:[first.id,first.id]})),null);
  assert.equal(decodeCartSelection(JSON.stringify({...vehicle,applicationId:first.id})),null);
  assert.equal(decodeCartSelection('x'.repeat(20001)),null);
});

test('server restoration preserves the membership snapshot when a new application joins the same version',async()=>{
  const resolve=makeResolveVehicleSelection(repository([...rows,newMember]));
  const result=await resolve({...vehicle,make:'Untrusted',model:'Untrusted'});assert(result.ok);assert.ok(result.value);
  assert.equal(result.value.vehicle.make,'HONDA');assert.equal(result.value.vehicle.applicationId,undefined);
  assert.deepEqual(result.value.applications.map(app=>app.id),rows.map(app=>app.id));
  assert.equal(result.value.vehicle.chassis,undefined);assert.equal(result.value.vehicle.engine,undefined);
  const cookie=encodeVehicleContextCookie(vehicle);assert.ok(cookie);
  const state=await makeStoredVehicleReader({read:async()=>cookie,parse:parseEncodedVehicleContext,
    resolve:async context=>{const value=await resolve(context);assert(value.ok);return value.value;}})();
  assert(state.ok);assert.equal(state.value.status,'valid');assert.deepEqual(state.value.vehicle?.applicationIds,vehicle.applicationIds);
});

test('removed members, changed groups and group-only legacy snapshots cannot expand into a fresh selection',async()=>{
  for(const applications of [[first,newMember],[{...first,bodyStyle:'Sedan'},second,newMember]]){
    const result=await makeResolveVehicleSelection(repository(applications))(vehicle);assert(result.ok);assert.equal(result.value,null);
  }
  for(const context of [{...vehicle,applicationIds:undefined},{...vehicle,variantGroup:undefined}]){
    const result=await makeResolveVehicleSelection(repository(rows))(context);assert(result.ok);assert.equal(result.value,null);
  }
});

test('browser restoration rebuilds quick versions from protected API responses without selecting a first member',async()=>{
  const all=[...rows,newMember],groups=groupFriendlyApplications(all);
  const client=makeVehicleLookupClient(async input=>{
    const url=String(input),data=url.includes('applications')?{applications:all,groups:groups.map(group=>({id:group.id,name:group.name,applicationIds:group.applications.map(app=>app.id)}))}
      :url.includes('models')?{models:[{id:model,name:'CIVIC',modelIds:[model],aliases:[]}]}:{makes:[{id:make,name:'HONDA'}]};
    return Response.json({ok:true,data});
  },Date.now,async()=> 'synthetic-token');
  const restored=await restoreVehicleContext(vehicle,client);assert.ok(restored);
  assert.equal(restored.applicationId,undefined);assert.deepEqual(restored.applicationIds,vehicle.applicationIds);
  assert.equal(await restoreVehicleContext({...vehicle,variantGroup:'removed'},client),null);
});
