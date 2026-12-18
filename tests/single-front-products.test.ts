import test from 'node:test';
import assert from 'node:assert/strict';
import {makeWiperProductMatches} from '../src/application/wiper-fitment';
import type {WiperEvidence} from '../src/domain/fitment';
import type {WiperSet} from '../src/domain/storefront';

const single:WiperSet={id:'one',sku:'WPFP0024',slug:'one',name:'Front Blade',setType:'front_single',driverLengthIn:24,
  passengerLengthIn:null,rearLengthIn:null,price:27,compareAtPrice:45,active:true,commerceStatus:'active',checkoutEnabled:true,purchasable:true};
const evidence:WiperEvidence={applicationId:'a',configurationId:'c',driverLengthIn:24,passengerLengthIn:null,rearLengthIn:null,
  frontConnector:'2',rearConnector:null,frontBladeCount:1};

test('wiper result products distinguish explicit single, pair and incomplete evidence',async()=>{
  const requests:string[]=[];
  const read=makeWiperProductMatches({getWiperSetBySku:async sku=>{requests.push(sku);return single;},
    getWiperSetByLengths:async()=>({...single,sku:'WPFP1824',setType:'front_pair',passengerLengthIn:18}),getWiperRearAddonByLength:async()=>null});
  const result=await read([evidence,{...evidence,applicationId:'pair',frontBladeCount:2,passengerLengthIn:18},
    {...evidence,applicationId:'unknown',frontBladeCount:null}]);
  assert(result.ok);assert.deepEqual(requests,['WPFP0024']);
  assert.equal(result.value[0]?.front?.setType,'front_single');assert.equal(result.value[0]?.decision.status,'fits');
  assert.equal(result.value[1]?.front?.setType,'front_pair');assert.equal(result.value[1]?.decision.status,'fits');
  assert.equal(result.value[2]?.front,null);assert.equal(result.value[2]?.decision.status,'not-listed');
});

test('wiper product result bounds public data and returns a failure Result on read errors',async()=>{
  const read=makeWiperProductMatches({getWiperSetBySku:async()=>single,getWiperSetByLengths:async()=>null,getWiperRearAddonByLength:async()=>null});
  const result=await read(Array.from({length:25},()=>evidence));
  assert(result.ok);assert.equal(result.value.length,20);
  const failing=makeWiperProductMatches({getWiperSetBySku:async()=>{throw new Error('private');},getWiperSetByLengths:async()=>null,getWiperRearAddonByLength:async()=>null});
  assert.deepEqual(await failing([evidence]),{ok:false,error:{code:'WIPER_PRODUCTS_UNAVAILABLE'}});
});
