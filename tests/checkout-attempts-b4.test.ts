import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDurableCheckout } from '../src/application/checkout';
import { canonicalCheckout, reusableCheckout, type CheckoutAttempt, type CheckoutAttemptRepository, type AttemptIdentity } from '../src/domain/checkout';
import type { Result } from '../src/domain/result';
import { makeCheckoutPost, CheckoutRequestFailure } from '../src/interface/checkout';
const identity:AttemptIdentity={subjectHash:'a'.repeat(64),requestKey:'request-1',requestHash:'b'.repeat(64)};
function success<T,E>(result:Result<T,E>):T{assert.equal(result.ok,true);if(!result.ok)throw Error('Expected success');return result.value;}
const draft={orderJson:'{}',itemsJson:'[]',vehicleJson:null,paymentJson:'{"price":10}'};
function fixture(){
  const rows=new Map<string,{identity:AttemptIdentity;attempt:CheckoutAttempt}>();let prepared=0,providerObjects=0,payCalls=0,failAttach=false,failPay=false;
  const provider=new Map<string,{sessionId:string;checkoutUrl:string}>();
  const key=(i:AttemptIdentity)=>i.subjectHash+':'+i.requestKey;
  const repository:CheckoutAttemptRepository={
    async find(i){const row=rows.get(key(i));if(row&&row.identity.requestHash!==i.requestHash)throw new Error('CHECKOUT_CONFLICT');return row?.attempt??null;},
    async prepare(i,d){const old=await this.find(i);if(old)return old;prepared++;const attempt={orderId:'order-'+prepared,orderNumber:null,paymentJson:d.paymentJson,createdAt:1000,sessionId:null,checkoutUrl:null};rows.set(key(i),{identity:i,attempt});return attempt;},
    async finish(i,_orderId,payment){if(failAttach){failAttach=false;throw new Error('attach failed');}const row=rows.get(key(i));assert.ok(row);Object.assign(row.attempt,payment);}
  };
  const create=()=>makeDurableCheckout({repository,now:()=>2000,async pay(json,id){payCalls++;assert.equal(json,draft.paymentJson);if(!provider.has(id)){providerObjects++;provider.set(id,{sessionId:'cs_'+id,checkoutUrl:'https://checkout.stripe.test/'+id});}if(failPay){failPay=false;throw new Error('ambiguous provider timeout');}const value=provider.get(id);assert.ok(value);return value;}});
  return {create,repository,rows,state:()=>({prepared,providerObjects,payCalls}),failAttach:()=>{failAttach=true;},failPay:()=>{failPay=true;}};
}
test('A25: durable replay bypasses catalogue preparation and provider creation',async()=>{
  const f=fixture();const first=await f.create()(identity,async()=>draft);
  const second=await f.create()(identity,async()=>{throw new Error('catalogue is now unavailable');});
  assert.deepEqual(first,second);assert.deepEqual(f.state(),{prepared:1,providerObjects:1,payCalls:1});
});
test('A26: changed content conflicts before payment; same key on another subject stays isolated',async()=>{
  const f=fixture();const first=await f.create()(identity,async()=>draft);
  assert.deepEqual(await f.create()({...identity,requestHash:'c'.repeat(64)},async()=>draft),{ok:false,error:{code:'CHECKOUT_CONFLICT'}});
  const other=await f.create()({...identity,subjectHash:'d'.repeat(64)},async()=>draft);assert.notEqual(success(other).orderId,success(first).orderId);assert.equal(f.state().providerObjects,2);
});
test('A28: provider timeout and failed attachment recover the exact frozen order and provider parameters',async()=>{
  for(const failure of ['provider','attachment']){
    const f=fixture();if(failure==='provider')f.failPay();else f.failAttach();
    assert.deepEqual(await f.create()(identity,async()=>draft),{ok:false,error:{code:'CHECKOUT_UNAVAILABLE'}});
    await f.create()(identity,async()=>{throw new Error('must not reprice');});
    assert.deepEqual(f.state(),{prepared:1,providerObjects:1,payCalls:2});
  }
});
test('A27: preparation/storage failure never starts payment; old attempts do not outlive provider idempotency',async()=>{
  const f=fixture();assert.deepEqual(await f.create()(identity,async()=>{throw new Error('draft failed');}),{ok:false,error:{code:'CHECKOUT_UNAVAILABLE'}});assert.equal(f.state().payCalls,0);
  await f.repository.prepare(identity,draft);const row=[...f.rows.values()][0];assert.ok(row);row.attempt.createdAt=-24*60*60*1000;
  assert.deepEqual(await f.create()(identity,async()=>draft),{ok:false,error:{code:'CHECKOUT_RECOVERY_REQUIRED'}});assert.equal(f.state().payCalls,0);
  assert.equal(reusableCheckout({...row.attempt,createdAt:Number.NaN},100),false);assert.equal(reusableCheckout({...row.attempt,createdAt:101},100),false);
});
test('content canonicalization is order-stable, preserves arrays/null/quantities and ignores absent fields',()=>{
  assert.equal(canonicalCheckout({b:[1,null,{z:2,a:'x'}],a:true,c:undefined}),canonicalCheckout({a:true,b:[1,null,{a:'x',z:2}]}));
  assert.notEqual(canonicalCheckout({qty:1}),canonicalCheckout({qty:2}));assert.equal(canonicalCheckout(undefined),'null');
});
test('checkout HTTP rejects cross-site, oversized, malformed and invalid keys before dependencies',async()=>{
  let calls=0;const handler=makeCheckoutPost({parse:(value)=>value&&typeof value==='object'?value:null,async start(){calls++;return {url:'https://checkout.stripe.test',setCookie:null};}});
  const request=(body:string,headers:Record<string,string>={})=>new Request('https://nexautoparts.co.nz/api/checkout',{method:'POST',headers:{'Content-Type':'application/json','x-checkout-request-id':'synthetic-request',...headers},body});
  for(const [body,headers,status] of [['{}',{'sec-fetch-site':'cross-site'},403],['{}',{origin:'https://attacker.test'},403],['{}',{'Content-Type':'text/plain'},415],['x',{},400],['null',{},400],['x'.repeat(65537),{},413],['{}',{'x-checkout-request-id':'bad key'},400]] satisfies [string,Record<string,string>,number][]){assert.equal((await handler(request(body,headers))).status,status);}
  assert.equal(calls,0);const response=await handler(request('{}'));assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');
});
test('checkout HTTP refreshes identity before any order and returns safe conflict/recovery/storage errors',async()=>{
  for(const [message,status,cookie] of [['CHECKOUT_SESSION_REQUIRED',428,'signed-session=value; HttpOnly'],['CHECKOUT_CONFLICT',409,null],['CHECKOUT_RECOVERY_REQUIRED',409,null],['private storage credentials',503,null]] satisfies [string,number,string|null][]){
    const handler=makeCheckoutPost({parse:()=>({}),async start(){throw new CheckoutRequestFailure(message,cookie);}});
    const response=await handler(new Request('https://nexautoparts.co.nz/api/checkout',{method:'POST',headers:{'Content-Type':'application/json','x-checkout-request-id':'synthetic-request'},body:'{}'}));assert.equal(response.status,status);assert.equal(response.headers.get('set-cookie'),cookie);assert.doesNotMatch(await response.text(),/private storage credentials/);
  }
});
