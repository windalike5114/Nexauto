import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {capiEventIsFresh, capiRetryAt, type CapiEvent, type CapiRepository, type CapiSendResult} from '@/src/domain/meta-capi';
import {makeMetaCapi} from '@/src/application/meta-capi';
import {capiPaidSession, makeCapiBrowserPost} from '@/src/interface/meta-capi';
import {requestCapiContext, capiContact, makeCapiGateway, makeCapiRepository} from '@/src/infrastructure/meta-capi';
import {marketingActionEvent} from '@/src/domain/marketing';
import {emitMarketing, syncAdvertisingConsent} from '@/src/interface/marketing';

const now = Date.parse('2026-11-19T10:00:00Z');
const id = '11111111-1111-4111-8111-111111111111';
const context = {user: {client_user_agent: 'Synthetic browser', fbc: 'fb.1.1795080000000.synthetic'}};
const event: CapiEvent = {
  event_name: 'Purchase', event_id: 'purchase_' + 'a'.repeat(64), event_time: now / 1000,
  action_source: 'website', event_source_url: 'https://nexautoparts.co.nz/checkout',
  user_data: context.user, custom_data: {value: 53.4, currency: 'NZD'},
};
const command = {id:'evt_example', type:'checkout.session.completed', created: now / 1000, data: {object: {
  object:'checkout.session', id:'cs_live_synthetic', livemode:true, status:'complete',
  payment_status:'paid', currency:'nzd', amount_total:5340, metadata:{order_id:id},
}}};

function repository(patch: Partial<CapiRepository> = {}): CapiRepository {
  return {
    saveContext: async () => {}, context: async () => context,
    enqueue: async () => {}, claim: async () => [], finish: async () => {}, ...patch,
  };
}

test('CAPI purchase accepts only verified live paid sessions and keeps actual payment time and amount', () => {
  assert.deepEqual(capiPaidSession(command), {sessionId:'cs_live_synthetic', orderId:id, amount:53.4, time:now/1000});
  assert.ok(capiPaidSession({...command, type:'checkout.session.async_payment_succeeded'}));
  assert.equal(capiPaidSession({...command, type:'payment_intent.succeeded'}), null);
  assert.equal(capiPaidSession({...command, created:undefined}), null);
  for (const patch of [
    {livemode:false}, {payment_status:'unpaid'}, {amount_total:5.5}, {status:'open'},
    {id:'cs_test_synthetic'}, {currency:'usd'}, {metadata:{}},
  ]) assert.equal(capiPaidSession({...command, data:{object:{...command.data.object,...patch}}}), null);
});

test('CAPI freshness and retry bounds stop stale duplicates and cap failed sends', () => {
  assert.equal(capiEventIsFresh(now/1000, now), true);
  for (const time of [0, 1.5, NaN, now/1000+61, now/1000-47*3600]) {
    assert.equal(capiEventIsFresh(time, now), false);
  }
  assert.equal(capiRetryAt(1, now), now+60000);
  assert.equal(capiRetryAt(0, now), now+60000);
  assert.equal(capiRetryAt(9, now), now+3600000);
  assert.equal(capiRetryAt(10, now), null);
  assert.deepEqual(marketingActionEvent('AddToCart', [{sku:'WPFP1824',price:53.4,qty:2}]),
    {name:'AddToCart',content_ids:['WPFP1824'],value:106.8,currency:'NZD'});
});

test('queue delivery retains stable IDs and times across retries and classifies failure outcomes', async () => {
  const finishes: {result:CapiSendResult; retry:number|null}[] = [];
  const original = structuredClone(event);
  let response:CapiSendResult = {ok:false,code:'HTTP_503',retryable:true};
  let throws = false;
  const repo = repository({
    claim: async () => [{event,lease:id,attempts:1}],
    finish: async (_delivery,result,retry) => {finishes.push({result,retry});},
  });
  const app = makeMetaCapi({repository:repo,now:()=>now,gateway:{async send(sent) {
    assert.deepEqual(sent, original);
    if (throws) throw Error('synthetic disconnect');
    return response;
  }}});
  assert.deepEqual(await app.flush(), {ok:true,value:{attempted:1,sent:0}});
  assert.equal(finishes[0]?.retry, now+60000);
  response = {ok:true};
  assert.deepEqual(await app.flush(), {ok:true,value:{attempted:1,sent:1}});
  assert.equal(finishes[1]?.retry,null);
  response = {ok:false,code:'INVALID_EVENT',retryable:false};
  await app.flush();
  assert.equal(finishes[2]?.retry,null);
  throws = true;
  await app.flush();
  assert.equal(finishes[3]?.result.ok,false);
  const expired = makeMetaCapi({repository:{...repo,claim:async()=>[{event:{...event,event_time:1},lease:id,attempts:1}]},
    now:()=>now,gateway:{send:async()=>{throw Error('must not send stale data');}}});
  await expired.flush();
  assert.deepEqual(finishes[4]?.result,{ok:false,code:'EVENT_EXPIRED',retryable:false});
});

test('queue creation, missing contexts, disabled persistence and outages produce explicit Results', async () => {
  const calls: string[] = [];
  const repo=repository({saveContext:async()=>{calls.push('context');},enqueue:async()=>{calls.push('event');}});
  const app=makeMetaCapi({repository:repo,now:()=>now,gateway:{send:async()=>({ok:true})}});
  assert.deepEqual(await app.saveContext(id,null),{ok:true,value:undefined});
  assert.deepEqual(await app.context(id),{ok:true,value:context});
  assert.deepEqual(await app.enqueue(event),{ok:true,value:true});
  assert.deepEqual(await app.enqueue({...event,event_time:1}),{ok:true,value:false});
  assert.deepEqual(calls,['context','event']);
  assert.deepEqual(await app.flush(),{ok:true,value:{attempted:0,sent:0}});
  const unavailable=makeMetaCapi({repository:repository({claim:async()=>{throw Error('db unavailable');}}),
    now:()=>now,gateway:{send:async()=>({ok:true})}});
  assert.deepEqual(await unavailable.flush(),{ok:false,error:'CAPI_UNAVAILABLE'});
});

test('checkout matching respects ad consent, browser privacy signals and hashes permitted contacts', () => {
  const request=(patch:Record<string,string>={})=>new Request('https://nexautoparts.co.nz/checkout',{headers:{
    cookie:'nexauto-ad-consent=granted; _fbp=fb.1.1795080000000.123; _fbc=fb.1.1795080000000.click',
    'user-agent':'Synthetic browser','x-forwarded-for':'192.0.2.3',...patch,
  }});
  const match=requestCapiContext(request());
  assert.ok(match);
  assert.equal(match.user.fbp,'fb.1.1795080000000.123');
  assert.equal(match.user.fbc,'fb.1.1795080000000.click');
  assert.equal(match.user.client_ip_address,'192.0.2.3');
  for(const patch of [{cookie:''},{cookie:'nexauto-ad-consent=denied'},{dnt:'1'},{'sec-gpc':'1'},{'user-agent':''}]) {
    assert.equal(requestCapiContext(request(patch)),null);
  }
  assert.equal(requestCapiContext(request({'x-forwarded-for':'192.0.2.3, 127.0.0.1'}))?.user.client_ip_address,undefined);
  const hashed=capiContact(match,'  EXAMPLE@example.invalid ','021 123 4567');
  assert.deepEqual(hashed.user.em,[createHash('sha256').update('example@example.invalid').digest('hex')]);
  assert.deepEqual(hashed.user.ph,[createHash('sha256').update('64211234567').digest('hex')]);
  assert.equal(capiContact(context,null,null).user.em,undefined);
  assert.equal(capiContact(context,'not-email','123').user.ph,undefined);
});

test('Meta transport sends credentials only in headers and preserves response errors without private text', async () => {
  let body: unknown;
  const gateway=makeCapiGateway({pixelId:'1615532242770350',token:'synthetic-token',version:'v25.0',testCode:'TEST123'},
    async (url,init) => {
      assert.equal(String(url),'https://graph.facebook.com/v25.0/1615532242770350/events');
      assert.equal(new Headers(init?.headers).get('authorization'),'Bearer synthetic-token');
      body=JSON.parse(String(init?.body));
      return Response.json({events_received:1});
    });
  assert.deepEqual(await gateway.send(event),{ok:true});
  assert.deepEqual(body,{data:[event],test_event_code:'TEST123'});
  const transient=makeCapiGateway({pixelId:'1',token:'test',version:'v25.0'},
    async()=>Response.json({error:{code:4,is_transient:true,message:'private'}},{status:400}));
  assert.deepEqual(await transient.send(event),{ok:false,code:'META_4',retryable:true});
  const permanent=makeCapiGateway({pixelId:'1',token:'test',version:'v25.0'},
    async()=>Response.json({error:{code:100,message:'private'}},{status:400}));
  assert.deepEqual(await permanent.send(event),{ok:false,code:'META_100',retryable:false});
  const rejected=makeCapiGateway({pixelId:'1',token:'test',version:'v25.0'},
    async()=>Response.json({events_received:0},{status:503}));
  assert.deepEqual(await rejected.send(event),{ok:false,code:'HTTP_503',retryable:true});
});

test('browser CAPI endpoint rejects forged purchases, private paths, cross-site requests and quota excess', async () => {
  const body={event:{name:'AddToCart',event_id:'action_'+id,value:53.4,currency:'NZD',content_ids:['WPFP1824']},path:'/cart'};
  const request=(payload:unknown=body,origin='https://nexautoparts.co.nz')=>new Request('https://nexautoparts.co.nz/api/marketing/events',
    {method:'POST',headers:{origin},body:JSON.stringify(payload)});
  let enabled=true,allowed=true,matching=true;
  const recorded:CapiEvent[]=[];
  const endpoint=makeCapiBrowserPost({enabled:()=>enabled,context:()=>matching?context:null,allow:async()=>allowed,
    now:()=>now,record:async value=>{recorded.push(value);return {ok:true,value:true};}});
  assert.equal((await endpoint(request())).status,202);
  assert.equal(recorded[0]?.event_id,body.event.event_id);
  assert.equal(recorded[0]?.event_name,'AddToCart');
  for(const payload of [{...body,path:'/account'},{...body,path:'/checkout?email=private'},
    {...body,event:{...body.event,name:'Purchase'}}, {...body,event:{...body.event,event_id:'purchase_'+'a'.repeat(64)}},
    {...body,event:{...body.event,content_ids:[]}}, {...body,event:{...body.event,email:'private'}}]) {
    assert.equal((await endpoint(request(payload))).status,400);
  }
  assert.equal((await endpoint(request(body,'https://other.invalid'))).status,403);
  allowed=false;assert.equal((await endpoint(request())).status,429);
  matching=false;assert.equal((await endpoint(request())).status,403);
  enabled=false;assert.equal((await endpoint(request())).status,202);
});

test('CAPI persistence keeps duplicate events immutable and updates only the current delivery lease', async () => {
  const requests:{url:string;body:unknown}[]=[];
  const sdk=createClient('http://127.0.0.1:54321','synthetic',{auth:{persistSession:false},global:{fetch:async(input,init)=>{
    const url=String(input);
    requests.push({url,body:init?.body?JSON.parse(String(init.body)):null});
    if(url.includes('/rpc/'))return Response.json([{payload:event,lease:id,attempts:1}]);
    if(init?.method==='GET')return Response.json({context});
    return new Response(null,{status:204});
  }}});
  const repo=makeCapiRepository(()=>sdk);
  await repo.saveContext(id,context);
  assert.deepEqual(await repo.context(id),context);
  await repo.enqueue(event);
  assert.deepEqual(await repo.claim(20),[{event,lease:id,attempts:1}]);
  await repo.finish({event,lease:id,attempts:1},{ok:true},null);
  assert(requests[2]?.url.includes('on_conflict=event_id'));
  assert(requests[4]?.url.includes('lease=eq.'+id));
});

test('one cart action shares its ID and values between the Pixel and server paths', async () => {
  const keys=['window','document','location','localStorage','fetch'];
  const saved=keys.map(key=>Object.getOwnPropertyDescriptor(globalThis,key));
  const pixel:unknown[]=[];
  const server:unknown[]=[];
  let cookie='';
  Object.defineProperty(globalThis,'window',{configurable:true,value:{
    dispatchEvent(event:CustomEvent<unknown>){pixel.push(event.detail);return true;},
  }});
  Object.defineProperty(globalThis,'location',{configurable:true,value:new URL('https://nexautoparts.co.nz/cart?fbclid=real_click')});
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    get cookie(){return cookie+'; _fbp=fb.1.1795080000000.123';},set cookie(value:string){cookie=value;},
  }});
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=> 'granted'}});
  Object.defineProperty(globalThis,'fetch',{configurable:true,value:async(_input:unknown,init:RequestInit)=>{
    server.push(JSON.parse(String(init.body)));return Response.json({ok:true});
  }});
  try {
    const action=marketingActionEvent('AddToCart',[{sku:'WPFP1824',price:53.4,qty:1}]);
    emitMarketing(action);
    await Promise.resolve();
    assert.equal(pixel.length,1);
    assert.deepEqual(server,[{event:pixel[0],path:'/cart'}]);
    assert.match(JSON.stringify(pixel),/action_[a-f0-9-]{36}/);
    assert.match(cookie,/_fbc=fb\.1\.\d{13}\.real_click/);
    syncAdvertisingConsent(false);
    assert.match(cookie,/nexauto-ad-consent=denied/);
  } finally {
    keys.forEach((key,index)=>{
      const old=saved[index];
      if(old)Object.defineProperty(globalThis,key,old);
      else Reflect.deleteProperty(globalThis,key);
    });
  }
});
