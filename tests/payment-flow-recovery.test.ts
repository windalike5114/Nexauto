import test from 'node:test';
import assert from 'node:assert/strict';
import {withRequestDeadline} from '../src/interface/http';
import {requestAccount} from '../src/interface/account';
import {requestAuthentication,makeAuthHandler,authContinuationPath,accountContinuationHref,getAuthCallbackUrl} from '../src/interface/auth';
import {requestCheckout,requestCheckoutResume,type CheckoutPayload} from '../src/interface/checkout';
import {requestCartRefresh} from '../src/interface/commerce';
import {validateCartCoupon,readCheckoutResumeRequest,stableCheckoutRequest,rememberCheckoutResumeRequest,invalidateCheckoutRequest,clearCheckoutResumeRequest} from '../src/interface/cart';

const payload:CheckoutPayload={items:[],customer:{email:'qa@example.invalid'},welcomeRewardApplied:false,
  shippingAddress:{recipientName:'QA Buyer',phone:'0210000001',line1:'1 Example Road',city:'Auckland',postcode:'1010',country:'NZ'}};
const never:typeof fetch=()=>new Promise(()=>{});

test('deadline bounds ignored aborts, incomplete response bodies and caller cancellation',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let signal:AbortSignal|undefined;
  const hung=withRequestDeadline(async current=>{signal=current;return never('ignored');},20);
  const rejected=assert.rejects(hung,/timed out/);
  t.mock.timers.tick(20);await rejected;assert.equal(signal?.aborted,true);
  const body=new Response(new ReadableStream());
  const reading=assert.rejects(withRequestDeadline(()=>body.json(),20),/timed out/);
  t.mock.timers.tick(20);await reading;
  const parent=new AbortController();
  const cancelled=assert.rejects(withRequestDeadline(()=>never('ignored'),20,parent.signal),/cancelled/);
  parent.abort();await cancelled;
  let calls=0;
  await assert.rejects(withRequestDeadline(async()=>{calls++;},20,parent.signal),/cancelled/);
  assert.equal(calls,0);
});

test('account, resume, authentication, stock and coupon operations stop indefinite loading',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const account=requestAccount(never),resume=requestCheckoutResume('reference',never),auth=requestAuthentication({},never);
  const stock=assert.rejects(requestCartRefresh([],new AbortController().signal,never),/timed out/);
  const coupon=assert.rejects(validateCartCoupon('SAVE',50,undefined,never),/timed out/);
  t.mock.timers.tick(15000);
  assert.equal((await account).ok,false);assert.equal((await auth).ok,false);
  const draft=await resume;assert.equal(draft.ok,false);if(!draft.ok)assert.equal(draft.error.blocked,false);
  await stock;await coupon;
  assert.deepEqual(await requestAccount(async()=>new Response(null,{status:401})),{ok:true,value:null});
  const review=await requestCheckoutResume('reference',async()=>new Response(null,{status:409}));
  assert.equal(review.ok,false);if(!review.ok)assert.equal(review.error.blocked,true);
});

test('a late checkout bootstrap cannot dispatch a payment creation after timeout',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const bootstrap=Promise.withResolvers<Response>();let posts=0;
  const result=requestCheckout(payload,()=> 'request',async(_url,init)=>{
    if(init?.method==='POST')posts++;
    return bootstrap.promise;
  });
  t.mock.timers.tick(25000);assert.equal((await result).ok,false);
  bootstrap.resolve(Response.json({ready:true}));
  await new Promise(resolve=>setImmediate(resolve));assert.equal(posts,0);
});

test('lost payment response retains its reference and an explicit unchanged retry uses the same identity',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const browser=mockBrowser();
  try{
    const reached=Promise.withResolvers<void>(),keys:string[]=[];
    const first=requestCheckout(payload,stableCheckoutRequest,async(_url,init)=>{
      if(init?.method==='GET')return Response.json({ready:true});
      keys.push(new Headers(init?.headers).get('x-checkout-request-id')??'');reached.resolve();
      return new Promise(()=>{});
    });
    await reached.promise;t.mock.timers.tick(25000);
    const result=await first;assert.equal(result.ok,false);assert.equal(readCheckoutResumeRequest(),keys[0]);
    if(!result.ok)assert.match(result.error.message,/already paid/);
    browser.session.clear();
    const reordered:CheckoutPayload={shippingAddress:payload.shippingAddress,welcomeRewardApplied:false,customer:payload.customer,items:[]};
    const retry=await requestCheckout(reordered,stableCheckoutRequest,async(_url,init)=>{
      if(init?.method==='GET')return Response.json({ready:true});
      keys.push(new Headers(init?.headers).get('x-checkout-request-id')??'');
      return Response.json({url:'https://checkout.example.invalid/same-session'});
    });
    assert.equal(retry.ok,true);assert.equal(keys.length,2);assert.equal(keys[0],keys[1]);
    assert.doesNotMatch(browser.cookie(),/@|Example|QA Buyer/);
    assert.match(browser.cookie(),/SameSite=Lax/);assert.match(browser.cookie(),/Secure/);
  }finally{browser.restore();}
});

test('cross-tab recovery never reuses changed or invalidated checkout contents',()=>{
  const browser=mockBrowser();
  try{
    rememberCheckoutResumeRequest('reference','a'.repeat(64));browser.session.clear();
    assert.equal(readCheckoutResumeRequest(),'reference');
    assert.equal(stableCheckoutRequest('a'.repeat(64)),'reference');
    assert.notEqual(stableCheckoutRequest('b'.repeat(64)),'reference');
    invalidateCheckoutRequest();browser.session.clear();
    assert.equal(readCheckoutResumeRequest(),'reference');
    assert.notEqual(stableCheckoutRequest('a'.repeat(64)),'reference');
    clearCheckoutResumeRequest();invalidateCheckoutRequest();assert.equal(readCheckoutResumeRequest(),null);
    assert.match(browser.cookie(),/Max-Age=0/);
    browser.setCookie('__Host-nexauto_checkout_resume=%7B%22key%22%3A%22bad!%22%7D');
    assert.equal(readCheckoutResumeRequest(),null);
  }finally{browser.restore();}
});

test('auth continuation validates an exact local destination before invoking authentication',async()=>{
  let calls=0;
  const handler=makeAuthHandler(async(command,origin,next)=>{
    calls++;assert.equal(command.action,'sign-up');assert.equal(origin,'https://shop.test');assert.equal(next,'/checkout');
    assert.equal('returnTo' in command,false);return {ok:true,value:'confirmation-required'};
  });
  const input={action:'sign-up',input:{email:'qa@example.invalid',password:'secret1',confirmPassword:'secret1'},returnTo:'/checkout'};
  const post=(body:unknown)=>handler(new Request('https://shop.test/api/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}));
  for(const value of ['https://evil.test','//evil.test','/checkout?next=evil','/admin',['/checkout']]){
    assert.equal(authContinuationPath(value),'/account');assert.equal((await post({...input,returnTo:value})).status,400);
  }
  assert.equal(calls,0);assert.deepEqual(await(await post(input)).json(),{ok:true,value:'confirmation-required'});
  assert.equal(accountContinuationHref('/checkout'),'/account?next=%2Fcheckout');
  assert.equal(accountContinuationHref('/cart'),'/account?next=%2Fcheckout');
  assert.equal(accountContinuationHref('/shop'),'/account');
  assert.equal(new URL(getAuthCallbackUrl('https://shop.test','/checkout')).searchParams.get('next'),'/checkout');
});

function mockBrowser(){
  const originals={window:Object.getOwnPropertyDescriptor(globalThis,'window'),document:Object.getOwnPropertyDescriptor(globalThis,'document')};
  const session=new Map<string,string>();let cookie='';
  const storage={getItem:(key:string)=>session.get(key)??null,setItem:(key:string,value:string)=>session.set(key,value),removeItem:(key:string)=>session.delete(key)};
  Object.defineProperty(globalThis,'window',{configurable:true,value:{location:{protocol:'https:'},sessionStorage:storage}});
  Object.defineProperty(globalThis,'document',{configurable:true,value:{get cookie(){return cookie.includes('Max-Age=0')?'':cookie;},set cookie(value:string){cookie=value;}}});
  return {session,cookie:()=>cookie,setCookie:(value:string)=>{cookie=value;},restore:()=>{
    for(const key of ['window','document']){
      const original=key==='window'?originals.window:originals.document;
      if(original)Object.defineProperty(globalThis,key,original);else Reflect.deleteProperty(globalThis,key);
    }
  }};
}
