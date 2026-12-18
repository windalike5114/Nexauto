import test from 'node:test';
import assert from 'node:assert/strict';
import { requestAccount,mutateAccountVehicle } from '../src/interface/account';
import { makeCheckoutCompletion } from '../src/interface/checkout';

test('account client validates the complete public response and strips extra provider data',async () => {
  const account = { user:{id:'user',email:'buyer@example.invalid',token:'secret'},profile:{id:'profile',email:'buyer@example.invalid',name:null},
    vehicles:[{id:'v',applicationId:'a',label:null,make:'Toyota',model:'Corolla',year:2017,isDefault:true,lastUsedAt:null}],orders:[],rewards:{welcome:{percentOff:10,status:'available'}} };
  const result = await requestAccount(async (_url,init) => { assert.equal(init?.cache,'no-store');return Response.json(account); });
  assert.equal(result.ok && result.value?.vehicles[0]?.lastUsedAt,'');
  assert.doesNotMatch(JSON.stringify(result),/secret/);
  assert.deepEqual(await requestAccount(async () => Response.json({}, {status:401})),{ok:true,value:null});
  const broken = await requestAccount(async () => Response.json({private:'SQL error'}));
  assert.equal(broken.ok,false);assert.doesNotMatch(JSON.stringify(broken),/SQL error/);
});

test('account vehicle mutations require the displayed actor and validate the server reply',async()=>{
 const id='11111111-1111-4111-8111-111111111111';
 const vehicle={id,applicationId:'ap_12345678901234567890',label:null,make:'Toyota',model:'Corolla',year:2017,isDefault:true,lastUsedAt:''};
 let count=0;
 assert.equal((await mutateAccountVehicle({action:'default',id},{userId:id,transport:async(url,init)=>{
  count++;assert.equal(url,'/api/account/vehicles');assert.equal(init?.method,'PATCH');assert.equal(new Headers(init?.headers).get('X-Account-User'),id);
  assert.deepEqual(JSON.parse(String(init?.body)),{id,isDefault:true});return Response.json({vehicle});
 }})).ok,true);
 assert.equal((await mutateAccountVehicle({action:'delete',id},{userId:id,transport:async(url,init)=>{
  count++;assert.equal(url,'/api/account/vehicles?id='+id);assert.equal(init?.method,'DELETE');return Response.json({deletedVehicleId:id,replacementDefaultVehicleId:null});
 }})).ok,true);
 assert.equal((await mutateAccountVehicle({action:'delete',id},{userId:id,transport:async()=>Response.json({})})).ok,false);
 assert.equal((await mutateAccountVehicle({action:'delete',id:'bad&other=1'},{userId:id})).ok,false);assert.equal(count,2);
 const selection={makeId:'mk_12345678901234567890',modelId:'md_12345678901234567890',applicationId:'ap_12345678901234567890',year:'2017',make:'Toyota',model:'Corolla'};
 assert.equal((await mutateAccountVehicle({action:'save',vehicle:selection},{userId:id,transport:async(_url,init)=>{
  assert.equal(init?.method,'POST');assert.deepEqual(JSON.parse(String(init?.body)),{applicationId:selection.applicationId,applicationKind:'canonical',year:2017,source:'account'});return Response.json({vehicle});
 }})).ok,true);
 assert.equal((await mutateAccountVehicle({action:'save',vehicle:{...selection,applicationId:undefined}},{userId:id})).ok,false);
});

test('checkout completion requires server confirmation and is idempotent across effect replay',() => {
  const actions:string[]=[];
  const complete=makeCheckoutCompletion({persistEmptyCart:()=>{actions.push('persist');},emitComplete:()=>{actions.push('event');},clearCart:()=>{actions.push('clear');}});
  complete(false);assert.deepEqual(actions,[]);
  complete(true);complete(true);assert.deepEqual(actions,['persist','event','clear']);
  let clears=0;
  makeCheckoutCompletion({persistEmptyCart:()=>{throw Error('storage denied');},emitComplete:()=>{},clearCart:()=>{clears++;}})(true);
  assert.equal(clears,1);
});
