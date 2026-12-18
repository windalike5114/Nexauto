import test from 'node:test';
import assert from 'node:assert/strict';
import type {CapiEvent} from '@/src/domain/meta-capi';
import {makeCapiBrowserPost} from '@/src/interface/meta-capi';
import {makeCapiGateway} from '@/src/infrastructure/meta-capi';
import {emitMarketing, marketingEventSchema, syncAdvertisingConsent} from '@/src/interface/marketing';

const id='action_11111111-1111-4111-8111-111111111111';
const page={name:'PageView',page_path:'/specials',event_id:id};
function post(event:unknown=page,path='/specials') {
  return new Request('https://nexautoparts.co.nz/api/marketing/events',{method:'POST',
    headers:{Origin:'https://nexautoparts.co.nz'},body:JSON.stringify({event,path})});
}

test('PageView reaches CAPI with its public URL and shared ID, without a fictitious price',async()=>{
  const recorded:CapiEvent[]=[];
  const endpoint=makeCapiBrowserPost({enabled:()=>true,context:()=>({user:{client_user_agent:'Synthetic'}}),
    allow:async()=>true,now:()=>1795080000000,record:async event=>{recorded.push(event);return {ok:true,value:true};}});
  assert.equal((await endpoint(post())).status,202);
  assert.deepEqual(recorded[0],{event_name:'PageView',event_id:id,event_time:1795080000,action_source:'website',
    event_source_url:'https://nexautoparts.co.nz/specials',user_data:{client_user_agent:'Synthetic'},custom_data:{}});
  let payload:unknown;
  const gateway=makeCapiGateway({pixelId:'1',token:'synthetic',version:'v25.0'},async(_url,init)=>{
    payload=JSON.parse(String(init?.body));return Response.json({events_received:1});
  });
  const event=recorded[0];assert.ok(event);
  assert.deepEqual(await gateway.send(event),{ok:true});
  assert.deepEqual(payload,{data:[event]});
});

test('PageView rejects private routes, path mismatches, missing identifiers and monetary payloads',async()=>{
  const endpoint=makeCapiBrowserPost({enabled:()=>true,context:()=>({user:{client_user_agent:'Synthetic'}}),
    allow:async()=>true,now:()=>1795080000000,record:async()=>{throw Error('invalid event must not be queued');}});
  for(const [event,path] of [
    [{...page,page_path:'/admin'},'/admin'],[{...page,page_path:'/account'},'/account'],
    [{...page,page_path:'/checkout'},'/checkout'],[{...page,page_path:'/tracking/meta'},'/tracking/meta'],
    [{...page,page_path:'/shop?email=private'},'/shop?email=private'],[page,'/shop'],
    [{...page,event_id:undefined},'/specials'],[{...page,page_path:undefined},'/specials'],
    [{...page,value:53.4,currency:'NZD'},'/specials'],[{...page,content_ids:['WPFP1824']},'/specials'],
  ] satisfies [unknown,string][]) assert.equal((await endpoint(post(event,path))).status,400);
  assert.equal(marketingEventSchema.safeParse({...page,match_count:1}).success,false);
});

function withBrowser(action:(events:unknown[],requests:unknown[],cookies:string[])=>void) {
  const values=['window','document','location','localStorage','navigator','fetch'];
  const previous=values.map(key=>Object.getOwnPropertyDescriptor(globalThis,key));
  const events:unknown[]=[],requests:unknown[]=[],cookies:string[]=[];
  const mock={window:{dispatchEvent(event:CustomEvent<unknown>){events.push(event.detail);return true;}},
    document:{set cookie(value:string){cookies.push(value);},get cookie(){return '_fbp=fb.1.1795080000000.123';}},
    location:new URL('https://nexautoparts.co.nz/specials?fbclid=synthetic_click'),
    localStorage:{getItem:()=> 'granted'},navigator:{doNotTrack:'0'},
    fetch:async(_url:unknown,init:RequestInit)=>{requests.push(JSON.parse(String(init.body)));return Response.json({ok:true});}};
  for(const [key,value] of Object.entries(mock))Object.defineProperty(globalThis,key,{configurable:true,value});
  try{action(events,requests,cookies);}finally{
    values.forEach((key,index)=>{const value=previous[index];if(value)Object.defineProperty(globalThis,key,value);else Reflect.deleteProperty(globalThis,key);});
  }
}

test('browser PageView preserves one ID for Pixel and CAPI and never includes query parameters',()=>{
  withBrowser((events,requests)=>{
    emitMarketing({name:'PageView',page_path:'/specials'});
    assert.equal(events.length,1);
    assert.deepEqual(requests,[{event:events[0],path:'/specials'}]);
    assert.match(JSON.stringify(requests),/action_[a-f0-9-]{36}/);
    assert.equal(JSON.stringify(requests).includes('synthetic_click'),false);
  });
});

test('browser privacy signals suppress both marketing transports and the consent cookie',()=>{
  withBrowser((events,requests,cookies)=>{
    Object.defineProperty(navigator,'doNotTrack',{configurable:true,value:'1'});
    emitMarketing({name:'PageView',page_path:'/specials'});
    syncAdvertisingConsent(true);
    assert.equal(events.length,0);assert.equal(requests.length,0);
    assert(cookies.some(cookie=>cookie.startsWith('nexauto-ad-consent=denied')));
    Object.defineProperty(navigator,'doNotTrack',{configurable:true,value:'0'});
    Object.defineProperty(navigator,'globalPrivacyControl',{configurable:true,value:true});
    emitMarketing({name:'PageView',page_path:'/specials'});
    assert.equal(events.length,0);assert.equal(requests.length,0);
  });
});
