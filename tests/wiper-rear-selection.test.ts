import test from 'node:test';
import assert from 'node:assert/strict';
import {compatibleRearLength,type WiperEvidence} from '../src/domain/fitment';
import {makeWiperRearSelection} from '../src/application/wiper-purchase';
import type {WiperRearAddon} from '../src/domain/storefront';

const front={sku:'WPFP1226',category:'wipers',frontPair:[26,12]};
const row:WiperEvidence={applicationId:'a',configurationId:'config-a',driverLengthIn:26,passengerLengthIn:12,
  rearLengthIn:12,frontConnector:null,rearConnector:null};
const rear:WiperRearAddon={id:'rear-a',slug:'rear-12',name:'Rear blade',rearLengthIn:12,price:9.99,active:true,inventoryQuantity:999};

test('rear suggestion requires complete, unambiguous fitment for every selected application',()=>{
  assert.equal(compatibleRearLength(['a'],front,[row]),12);
  assert.equal(compatibleRearLength(['a','b'],front,[row,{...row,applicationId:'b'}]),12);
  assert.equal(compatibleRearLength(['a'],front,[row,{...row,applicationId:'unselected',rearLengthIn:14}]),12);
  for(const evidence of [[],[{...row,rearLengthIn:null}],[row,{...row,rearLengthIn:14}],
    [row,{...row,rearLengthIn:null}],[{...row,rearLengthIn:NaN}],[{...row,rearLengthIn:0}],
    [{...row,driverLengthIn:24}],[row,{...row,driverLengthIn:24}]]){
    assert.equal(compatibleRearLength(['a'],front,evidence),null);
  }
  assert.equal(compatibleRearLength(['a','missing'],front,[row]),null);
  assert.equal(compatibleRearLength([],front,[row]),null);
  assert.equal(compatibleRearLength(Array.from({length:501},(_,index)=>String(index)),front,[row]),null);
  assert.equal(compatibleRearLength(['a'],{...front,rearLength:12},[row]),null);
});

test('rear use case reads current commercial inventory and keeps sold-out rear optional',async()=>{
  const lengths:number[]=[];
  const read=makeWiperRearSelection({fitments:{wipers:async()=>[row]},wipers:{getWiperRearAddonByLength:async length=>{
    assert.notEqual(length,null);if(length!==null)lengths.push(length);return rear;
  }}});
  assert.deepEqual(await read(['a'],front),{ok:true,value:rear});
  assert.deepEqual(lengths,[12]);
  const soldOut=makeWiperRearSelection({fitments:{wipers:async()=>[row]},wipers:{getWiperRearAddonByLength:async()=>({...rear,inventoryQuantity:0})}});
  assert.deepEqual(await soldOut(['a'],front),{ok:true,value:{...rear,inventoryQuantity:0}});
});

test('rear use case avoids guesses and safely contains lookup failures',async()=>{
  let lookups=0;
  const wipers={getWiperRearAddonByLength:async()=>{lookups++;return null;}};
  const noFitment=makeWiperRearSelection({fitments:{wipers:async()=>[]},wipers});
  assert.deepEqual(await noFitment([],front),{ok:true,value:null});
  assert.deepEqual(await noFitment(Array.from({length:501},()=> 'a'),front),{ok:true,value:null});
  assert.deepEqual(await noFitment(['a'],front),{ok:true,value:null});assert.equal(lookups,0);
  assert.deepEqual(await makeWiperRearSelection({fitments:{wipers:async()=>[row]},wipers})(['a'],front),{ok:true,value:null});
  for(const deps of [{fitments:{wipers:async()=>{throw Error('private database');}},wipers},
    {fitments:{wipers:async()=>[row]},wipers:{getWiperRearAddonByLength:async()=>{throw Error('private inventory');}}}]){
    assert.deepEqual(await makeWiperRearSelection(deps)(['a'],front),{ok:false,error:{code:'WIPER_REAR_UNAVAILABLE'}});
  }
});
