import test from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';
import {quoteCoupon} from '../src/domain/coupon';
import {makeValidateCoupon} from '../src/application/coupon';
import {makeCouponHandler} from '../src/interface/coupon';
import {createStripeCouponAdapter} from '../lib/infrastructure/stripe/coupon.adapter';
import {makeSubmitContact} from '../src/application/contact';
import {makeContactHandler} from '../src/interface/contact';
import {makeSearchAddresses} from '../src/application/address-search';
import {makeAddressSearchHandler} from '../src/interface/address-search';
import {makeAddyRepository} from '../src/infrastructure/address-search';
import type {ContactEnquiry} from '../src/domain/contact';
const coupon={code:'SAVE10',label:'10% off',percentOff:10};

test('coupon quotes use cents, cap fixed discounts, and reject invalid benefits',()=>{
  assert.equal(quoteCoupon(coupon,49.99)?.discount,5);
  assert.equal(quoteCoupon({code:'FIXED',label:'NZD 10 off',amountOffMinor:1000},5)?.discount,5);
  for(const amount of [NaN,-1])assert.equal(quoteCoupon(coupon,amount),null);
  for(const invalid of [{...coupon,code:''},{...coupon,label:''},{...coupon,percentOff:NaN},{...coupon,percentOff:-1},
    {...coupon,percentOff:101},{...coupon,amountOffMinor:0},{...coupon,amountOffMinor:1.5},
    {code:'NONE',label:'No benefit'}])assert.equal(quoteCoupon(invalid,50),null);
});

test('coupon use case distinguishes invalid, missing, and unavailable providers',async()=>{
  assert.deepEqual(await makeValidateCoupon(()=>({resolveCoupon:async()=>coupon}))('SAVE10',50),{ok:true,value:{code:'SAVE10',label:'10% off',discount:5}});
  assert.deepEqual(await makeValidateCoupon(()=>null)('SAVE10',50),{ok:false,error:{code:'COUPON_UNAVAILABLE'}});
  for(const resolveCoupon of [async()=>null,async()=>({...coupon,percentOff:200})])
    assert.deepEqual(await makeValidateCoupon(()=>({resolveCoupon}))('BAD',50),{ok:false,error:{code:'COUPON_INVALID'}});
  assert.deepEqual(await makeValidateCoupon(()=>({resolveCoupon:async()=>{throw Error('private');}}))('BAD',50),{ok:false,error:{code:'COUPON_UNAVAILABLE'}});
});

test('coupon HTTP validates origin, JSON and amount before provider calls',async()=>{
  let calls=0;
  const handler=makeCouponHandler(makeValidateCoupon(()=>({resolveCoupon:async()=>{calls++;return coupon;}})));
  for(const body of ['{broken',JSON.stringify({code:'SAVE10',amount:-1}),JSON.stringify({code:'SAVE10',amount:'50'})])
    assert.equal((await handler(new Request('https://shop.test/coupon',{method:'POST',body}))).status,400);
  assert.equal((await handler(new Request('https://shop.test/coupon',{method:'POST',body:'{}',headers:{Origin:'https://other.test'}}))).status,403);
  assert.equal(calls,0);
  assert.equal((await handler(new Request('https://shop.test/coupon',{method:'POST',body:JSON.stringify({code:'SAVE10',amount:50})}))).status,200);
  assert.equal(calls,1);
});

test('Stripe coupon adapter validates the provider benefit and NZD fixed currency',async()=>{
  let response:unknown={data:[{code:'SAVE10',coupon:{valid:true,percent_off:10}}]};
  const stripe=new Stripe('sk_test_synthetic',{httpClient:Stripe.createFetchHttpClient(async()=>Response.json(response))});
  const adapter=createStripeCouponAdapter(stripe);
  assert.equal((await adapter.resolveCoupon('SAVE10'))?.percentOff,10);
  response={data:[{code:'FIXED',coupon:{valid:true,amount_off:1000,currency:'nzd'}}]};
  assert.equal((await adapter.resolveCoupon('FIXED'))?.amountOffMinor,1000);
  response={data:[{code:'FOREIGN',coupon:{valid:true,amount_off:1000,currency:'usd'}}]};
  assert.equal(await adapter.resolveCoupon('FOREIGN'),null);
  response={data:[{code:'EXPIRED',coupon:{valid:false}}]};assert.equal(await adapter.resolveCoupon('EXPIRED'),null);
  response={data:[]};assert.equal(await adapter.resolveCoupon('MISSING'),null);
  response={data:[{code:'BAD',coupon:{valid:true,percent_off:101}}]};await assert.rejects(adapter.resolveCoupon('BAD'));
});

test('contact sanitises validated fields and treats the honeypot without sending',async()=>{
  const enquiries:ContactEnquiry[]=[];
  const handler=makeContactHandler({rateLimited:()=>false,submit:makeSubmitContact({save:async input=>{enquiries.push(input);},send:async()=>{}},async()=>null)});
  const request=(body:unknown)=>new Request('https://shop.test/contact',{method:'POST',body:JSON.stringify(body)});
  assert.equal((await handler(request({company:'bot'}))).status,200);assert.equal(enquiries.length,0);
  assert.equal((await handler(request({name:7,email:'invalid',message:'Hi'}))).status,400);
  assert.equal((await handler(request({name:' Buyer\u0000 ',email:'BUYER@example.invalid',message:' Need blades ',vehicle:'2018 Toyota',sourceUrl:'javascript:alert(1)'}))).status,200);
  assert.equal(enquiries[0]?.email,'buyer@example.invalid');assert.equal(enquiries[0]?.name,'Buyer');
  assert.equal(enquiries[0]?.message,'Vehicle: 2018 Toyota\n\nNeed blades');
  assert.equal(enquiries[0]?.sourceUrl,'https://nexautoparts.co.nz');
});

test('contact rate limits, rejects malformed bodies and does not expose delivery errors',async()=>{
  let calls=0;
  const submit=makeSubmitContact({save:async()=>{throw Error('table unavailable');},send:async()=>{calls++;throw Error('private provider error');}},async()=>null);
  const request=()=>new Request('https://shop.test/contact',{method:'POST',body:JSON.stringify({name:'Buyer',email:'buyer@example.invalid',message:'Hi'})});
  assert.equal((await makeContactHandler({rateLimited:()=>true,submit})(request())).status,429);assert.equal(calls,0);
  const handler=makeContactHandler({rateLimited:()=>false,submit});
  assert.equal((await handler(new Request('https://shop.test/contact',{method:'POST',body:'{broken'}))).status,400);
  const failed=await handler(request());assert.equal(failed.status,503);assert.equal(calls,1);
  assert.equal((await failed.text()).includes('private provider'),false);
  const successful=makeSubmitContact({save:async()=>{throw Error('table unavailable');},send:async()=>{calls++;}},async()=>null);
  assert.equal((await successful({name:'Buyer',email:'buyer@example.invalid',message:'Hi',partOrSku:'',sourcePage:'Website',sourceUrl:'https://shop.test',productName:'',productSku:'',vehicle:''})).ok,true);
});

test('address search bounds queries and returns failures without provider data',async()=>{
  let query='';
  const search=makeSearchAddresses({search:async text=>{query=text;return [];}});
  assert.deepEqual(await search(' abc '),{ok:true,value:[]});assert.equal(query,'');
  assert.equal((await search('a'.repeat(200))).ok,true);assert.equal(query.length,120);
  assert.deepEqual(await makeSearchAddresses(null)('Queen Street'),{ok:true,value:[]});
  assert.deepEqual(await makeSearchAddresses({search:async()=>{throw Error('private');}})('Queen Street'),{ok:false,error:{code:'ADDRESS_SEARCH_UNAVAILABLE'}});
  const handler=makeAddressSearchHandler(search,true);
  assert.equal((await handler(new Request('https://shop.test/address?q=one&q=two'))).status,400);
  assert.deepEqual(await (await handler(new Request('https://shop.test/address?q=Queen'))).json(),{configured:true,suggestions:[]});
});

test('address provider uses the NZ service, rejects incomplete delivery details and handles outages',async()=>{
  let response:unknown={addresses:[{id:1,a:'1 Queen Street, Auckland 1010'}]};
  const provider=makeAddyRepository('synthetic-key','synthetic-secret',async input=>{
    const url=new URL(String(input));assert.equal(url.origin,'https://api-nz.addysolutions.com');
    assert.equal(url.searchParams.get('secret'),'synthetic-secret');
    return Response.json(response);
  });
  const rows=await provider.search('Queen Street');assert.equal(rows.length,1);assert.equal(rows[0]?.placeId,'addy:1');
  response={id:1,number:'1',postcode:'1010',full:'Auckland',paf:false,type:'NonPostal'};
  assert.equal(await provider.resolve('addy:1'),null);
  response={addresses:[{id:'invalid',a:'Invalid'}]};await assert.rejects(provider.search('Queen Street'));
  const unavailable=makeAddyRepository('synthetic-key','synthetic-secret',async()=>Response.json({error:'down'},{status:503}));
  await assert.rejects(unavailable.search('Queen Street'));
});
