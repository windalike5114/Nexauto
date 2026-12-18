import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {checkoutReturnOrigin,resumableCheckout,differentCheckoutAddresses,type CheckoutResumeRecord} from '../src/domain/checkout';
import {makeReadCheckoutResume} from '../src/application/checkout';
import {makeCheckoutResumeRepository} from '../src/infrastructure/checkout';
import {makeCheckoutResumeGet,requestCheckoutResume,decodeCheckoutResumePayment,requestCheckout} from '../src/interface/checkout';
import {readCheckoutResumeRequest,rememberCheckoutResumeRequest,clearCheckoutResumeRequest,invalidateCheckoutRequest,stableCheckoutRequest} from '../src/interface/cart';

const billing={recipientName:'QA Billing',phone:'0210000001',line1:'1 Example Road',city:'Auckland',postcode:'1010',country:'NZ'} satisfies CheckoutResumeRecord['details']['billingAddress'];
const shipping={...billing,line1:'2 Example Lane',city:'Wellington',postcode:'6011',deliveryNotes:'Leave at reception'};
const details={email:'qa@example.invalid',billingAddress:billing,shippingAddress:shipping,hasDifferentShippingAddress:true,deliveryNotes:'Leave at reception'};
const record:CheckoutResumeRecord={createdAt:1000,status:'pending',inventoryState:'reserved',details};

test('payment returns preserve only exact official origins and explicit local development origins',()=>{
  for(const origin of ['https://nexautoparts.co.nz','https://www.nexautoparts.co.nz'])
    assert.deepEqual(checkoutReturnOrigin(`${origin}/api/checkout`,'https://nexautoparts.co.nz',true),{ok:true,value:origin});
  for(const origin of ['https://evil.example','https://nexautoparts.co.nz.evil.example','http://nexautoparts.co.nz','https://www.nexautoparts.co.nz:444','https://user:secret@nexautoparts.co.nz','https://preview.vercel.app','invalid'])
    assert.equal(checkoutReturnOrigin(origin,'https://nexautoparts.co.nz',true).ok,false);
  assert.deepEqual(checkoutReturnOrigin('http://localhost:3100/api/checkout','http://localhost:3100',false),{ok:true,value:'http://localhost:3100'});
  assert.equal(checkoutReturnOrigin('http://localhost:3101','http://localhost:3100',false).ok,false);
  assert.equal(checkoutReturnOrigin('http://localhost:3100','bad configuration',false).ok,false);
  assert.equal(checkoutReturnOrigin('https://evil.example','https://evil.example',false).ok,false);
  assert.equal(checkoutReturnOrigin('http://localhost:3100','http://localhost:3100',true).ok,false);
});

test('draft retention ends at 24 hours and never restores paid, cancelled or future records',()=>{
  assert.equal(resumableCheckout(record,1000),true);
  assert.equal(resumableCheckout(record,86400999),true);
  assert.equal(resumableCheckout(record,86401000),false);
  assert.equal(resumableCheckout(record,999),false);
  for(const status of ['paid','cancelled','failed'])assert.equal(resumableCheckout({...record,status},2000),false);
});

test('resume preserves both addresses, notes and an explicitly selected identical shipping address',()=>{
  const decoded=decodeCheckoutResumePayment(JSON.stringify({customerEmail:details.email,billingAddress:billing,shippingAddress:shipping}));
  assert.deepEqual(decoded,details);
  const same=decodeCheckoutResumePayment(JSON.stringify({customerEmail:details.email,shippingAddress:billing}));
  assert.equal(same.hasDifferentShippingAddress,false);assert.equal(same.deliveryNotes,'');
  assert.deepEqual(same.billingAddress,billing);
  assert.equal(decodeCheckoutResumePayment(JSON.stringify({customerEmail:details.email,billingAddress:billing,shippingAddress:billing,hasDifferentShippingAddress:true})).hasDifferentShippingAddress,true);
  assert.equal(differentCheckoutAddresses(billing,{...billing,line2:'',deliveryNotes:'note'}),false);
  assert.throws(()=>decodeCheckoutResumePayment('{not JSON'));
  assert.throws(()=>decodeCheckoutResumePayment(JSON.stringify({customerEmail:'bad',shippingAddress:billing})));
});

test('the use case reads only the supplied server subject and reference and handles released/review drafts safely',async()=>{
  const read=makeReadCheckoutResume({read:async(subject,key)=>{
    assert.equal(subject,'server-subject');assert.equal(key,'request-1');return record;
  }},()=>2000);
  assert.deepEqual(await read('server-subject','request-1'),{ok:true,value:{...details,canReuse:true}});
  const released=makeReadCheckoutResume({read:async()=>({...record,inventoryState:'released'})},()=>2000);
  assert.deepEqual(await released('owner','request'),{ok:true,value:{...details,canReuse:false}});
  const review=makeReadCheckoutResume({read:async()=>({...record,inventoryState:'review'})},()=>2000);
  assert.equal((await review('owner','request')).ok,false);
  for(const stored of [null,{...record,status:'paid'},{...record,createdAt:3000}]){
    const unavailable=makeReadCheckoutResume({read:async()=>stored},()=>2000);
    assert.deepEqual(await unavailable('owner','request'),{ok:true,value:null});
  }
  assert.equal((await makeReadCheckoutResume({read:async()=>{throw Error('private database detail');}},()=>2000)('a','b')).ok,false);
});

test('repository applies both ownership filters before returning validated frozen details',async()=>{
  const urls:URL[]=[];
  const db=createClient('https://db.example.invalid','fixture-key',{global:{fetch:async input=>{
    const url=new URL(String(input));urls.push(url);
    const allowed=url.searchParams.get('subject_hash')==='eq.owner-A'&&url.searchParams.get('request_key')==='eq.request-A';
    return Response.json(allowed?{created_at:'2026-11-10T00:00:00Z',payment_json:JSON.stringify({customerEmail:details.email,billingAddress:billing,shippingAddress:shipping}),orders:{status:'pending',inventory_state:'reserved'}}:null);
  }},auth:{persistSession:false}});
  const repo=makeCheckoutResumeRepository(()=>db,decodeCheckoutResumePayment);
  assert.deepEqual((await repo.read('owner-A','request-A'))?.details,details);
  assert.equal(await repo.read('owner-B','request-A'),null);
  assert.equal(await repo.read('owner-A','other-request'),null);
  assert.match(urls[0]?.searchParams.get('select')??'',/orders!inner/);
});

test('resume HTTP boundary rejects cross-origin/repeated references and never publicly caches personal data',async()=>{
  let reads=0;
  const handler=makeCheckoutResumeGet(async()=>{reads++;return {ok:true,value:{...details,canReuse:true}};});
  const base='https://www.nexautoparts.co.nz/api/checkout/resume';
  for(const query of ['', '?request_id=bad!','?request_id=a&request_id=b','?request_id=a&extra=1'])
    assert.equal((await handler(new Request(base+query))).status,400);
  for(const headers of [{origin:'https://evil.example'},{'sec-fetch-site':'cross-site'}])
    assert.equal((await handler(new Request(base+'?request_id=a',{headers}))).status,403);
  assert.equal(reads,0);
  const response=await handler(new Request(base+'?request_id=request-A'));
  assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');
  assert.equal(response.headers.get('x-content-type-options'),'nosniff');assert.deepEqual(await response.json(),{draft:{...details,canReuse:true}});
  const missing=makeCheckoutResumeGet(async()=>({ok:true,value:null}));
  assert.deepEqual(await(await missing(new Request(base+'?request_id=a'))).json(),{draft:null});
});

test('storage and decoding failures stay generic and the client accepts only validated drafts',async()=>{
  const base='https://nexautoparts.co.nz/api/checkout/resume?request_id=a';
  for(const read of [async()=>({ok:false,error:'CHECKOUT_RESUME_UNAVAILABLE'} satisfies Awaited<ReturnType<ReturnType<typeof makeReadCheckoutResume>>>),async()=>{throw Error('private storage detail');}]){
    const response=await makeCheckoutResumeGet(read)(new Request(base));
    assert.equal(response.status,503);assert.doesNotMatch(await response.text(),/private storage detail/);
  }
  let calls=0;
  assert.deepEqual(await requestCheckoutResume(null,async()=>{calls++;throw Error();}),{ok:true,value:null});assert.equal(calls,0);
  const ok=await requestCheckoutResume('request-A',async(input,init)=>{
    assert.match(String(input),/request_id=request-A/);assert.equal(init?.cache,'no-store');return Response.json({draft:{...details,canReuse:true}});
  });
  assert.deepEqual(ok,{ok:true,value:{...details,canReuse:true}});
  for(const body of [{draft:{...details,email:'bad'}},{draft:'private raw payload'},{wrong:true}])
    assert.equal((await requestCheckoutResume('a',async()=>Response.json(body))).ok,false);
  assert.equal((await requestCheckoutResume('a',async()=>Response.json({draft:null},{status:503}))).ok,false);
  assert.equal((await requestCheckoutResume('a',async()=>{throw Error('offline');})).ok,false);
});

test('browser stores only a resume identifier and keeps it through request invalidation',async()=>{
  const values=new Map<string,string>();
  const storage={getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);},removeItem:(key:string)=>{values.delete(key);}};
  const original=Object.getOwnPropertyDescriptor(globalThis,'window');
  Object.defineProperty(globalThis,'window',{configurable:true,value:{sessionStorage:storage,localStorage:storage}});
  try{
    assert.equal(readCheckoutResumeRequest(),null);
    rememberCheckoutResumeRequest('bad!');assert.equal(readCheckoutResumeRequest(),null);
    const key=stableCheckoutRequest('payload-hash');
    const result=await requestCheckout({items:[],customer:{email:details.email},shippingAddress:shipping,welcomeRewardApplied:false},()=>key,async(_input,init)=>Response.json(init?.method==='POST'?{url:'https://checkout.stripe.com/c/pay/cs_test_fixture'}:{ready:true}));
    assert.equal(result.ok,true);assert.equal(readCheckoutResumeRequest(),key);
    invalidateCheckoutRequest();assert.equal(readCheckoutResumeRequest(),key);
    assert.ok([...values.values()].every(value=>!value.includes('@')&&!value.includes('Example Road')));
    clearCheckoutResumeRequest();assert.equal(readCheckoutResumeRequest(),null);
    values.set('nexauto-checkout-request-id','legacy-request');assert.equal(readCheckoutResumeRequest(),'legacy-request');
  }finally{if(original)Object.defineProperty(globalThis,'window',original);else Reflect.deleteProperty(globalThis,'window');}
  assert.equal(readCheckoutResumeRequest(),null);rememberCheckoutResumeRequest('a');clearCheckoutResumeRequest();
});
