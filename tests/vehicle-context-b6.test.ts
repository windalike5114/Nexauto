import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { globalVehicleContext,isCompleteVehicleContext,type VehicleContext,type VehicleRepository } from '../src/domain/vehicle';
import { parseVehicleContext,parseEncodedVehicleContext,withoutVehicleParams } from '../src/interface/vehicle-context';
import { resultValue } from '../src/interface/result';
import { bootstrapView } from '../src/interface/vehicle-selection';
import { makeResolveVehicleSelection,makeStoredVehicleReader } from '../src/application/vehicle-selection';
import { makeVehicleLookupClient,VehicleLookupError,lookupView,beginLookup,restoreVehicleContext,type LookupState } from '../src/interface/vehicle-client';
import { saveVehicleContext, readVehicleContextFromBrowser, persistVehicleContextCookie, clearVehicleContext } from '@/src/interface/vehicle-context';
const make='mk_'+ 'a'.repeat(20),model='md_'+'b'.repeat(20),alias='md_'+'c'.repeat(20),application='ap_'+'d'.repeat(20);
const vehicle:VehicleContext={makeId:make,modelId:alias,year:'2017',make:'Untrusted make',model:'Untrusted model',applicationId:application,applicationIds:[application]};
const app={id:application,seriesId:'s',seriesName:'NZE161',powertrainId:'p',engine:'1.5L Petrol — 1NZ-FE',variantId:'v',variantName:'Wagon FWD',bodyStyle:'Wagon',driveType:'FWD',vehicleClass:'Passenger'};
const repository:Pick<VehicleRepository,'applications'|'makes'|'models'>={makes:async()=>[{id:make,name:'TOYOTA'}],models:async()=>[{id:model,name:'Vitz / Yaris',aliases:['VITZ','YARIS'],modelIds:[model,alias]}],applications:async()=>[app]};
const json=(body:unknown,status=200,headers:Record<string,string>={})=>new Response(JSON.stringify(status===200?{ok:true,data:body}:body),{status,headers:{'content-type':'application/json',...headers}});
function deferred<T>(){let complete:((value:T)=>void)|undefined;return {promise:new Promise<T>(resolve=>{complete=resolve;}),complete:(value:T)=>complete?.(value)};}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('B6 A43: malformed context and contradictory members are rejected without partial recovery',()=>{
  assert.equal(parseVehicleContext(null),null);assert.equal(parseVehicleContext('{'),null);assert.equal(parseVehicleContext('x'.repeat(20001)),null);
  for(const change of [{year:2017},{year:'2017.0'},{make:{}},{applicationIds:[application,7]},{applicationIds:[application,application]},{applicationIds:['other']},{year:'1885'},{year:'2101'}])
    assert.equal(parseVehicleContext(JSON.stringify({...vehicle,...change})),null);
  assert.ok(parseVehicleContext(JSON.stringify({...vehicle,bodyConfiguration:'',engine:''})));
  assert.ok(parseEncodedVehicleContext(encodeURIComponent(JSON.stringify(vehicle))));
  assert.equal(parseEncodedVehicleContext('%ZZ'),null);assert.equal(parseEncodedVehicleContext('x'.repeat(4097)),null);
  assert.equal(parseEncodedVehicleContext(encodeURIComponent(JSON.stringify({...vehicle,applicationId:'legacy-id',applicationIds:['legacy-id']}))),null);
  assert.equal(isCompleteVehicleContext({...vehicle,applicationIds:[]}),false);
  assert.equal(globalVehicleContext(null),null);
  assert.equal(withoutVehicleParams('/shop?catalog=old&year=2017&q=NBP&category=brakes&fit=vehicle&page=2#change-vehicle'),'/shop?q=NBP&category=brakes&fit=vehicle');
});
test('B6 A40/A43: server rebuild preserves market alias identity and replaces every client label',async()=>{
  const resolve=makeResolveVehicleSelection(repository),result=resultValue(await resolve(vehicle));assert.ok(result);
  assert.equal(result.vehicle.modelId,alias);assert.equal(result.vehicle.model,'Vitz / Yaris');assert.equal(result.vehicle.make,'TOYOTA');assert.equal(result.vehicle.chassis,'NZE161');
  assert.deepEqual(result.vehicle.applicationIds,[application]);
  assert.equal(resultValue(await resolve(null)),null);
  assert.equal(resultValue(await resolve({...vehicle,applicationIds:['deleted'],applicationId:undefined})),null);
  assert.equal(resultValue(await resolve({...vehicle,variantGroup:'retired'})),null);
  assert.equal(resultValue(await makeResolveVehicleSelection({...repository,makes:async()=>[]})(vehicle)),null);
  assert.equal(resultValue(await makeResolveVehicleSelection({...repository,models:async()=>[]})(vehicle)),null);
});
test('B6 bootstrap distinguishes missing, malformed, unavailable and removed selections',async()=>{
  const reader=(read:()=>Promise<string|undefined>,parse:(raw:string)=>VehicleContext|null,resolve:(context:VehicleContext)=>Promise<{vehicle:VehicleContext}|null>)=>makeStoredVehicleReader({read,parse,resolve})().then(bootstrapView);
  assert.equal((await reader(async()=>undefined,()=>vehicle,async()=>null)).status,'missing');
  assert.equal((await reader(async()=>'bad',()=>null,async()=>null)).status,'invalid');
  const unavailable=await reader(async()=>'cookie',()=>vehicle,async()=>{throw Error('private DB message');});
  assert.equal(unavailable.status,'unavailable');assert.deepEqual(unavailable.savedVehicle,vehicle);assert.equal(unavailable.vehicle,null);
  assert.equal((await reader(async()=>{throw Error('headers unavailable');},()=>vehicle,async()=>null)).status,'unavailable');
  const stale=await reader(async()=>'cookie',()=>vehicle,async()=>null);assert.equal(stale.status,'invalid');assert.deepEqual(stale.savedVehicle,vehicle);
  assert.equal((await reader(async()=>'cookie',()=>vehicle,async()=>({vehicle}))).status,'valid');
});
test('B6 A41: delayed reads cannot publish after cancellation and scope changes never reuse old options',async()=>{
  const a=deferred<string>(),b=deferred<string>(),published:LookupState<string>[]=[];
  const cancel=beginLookup('make-A',()=>a.promise,value=>published.push(value));
  const scoped=lookupView('make-B',published[0]!);assert.equal(scoped.value,null);assert.equal(scoped.pending,true);
  cancel();beginLookup('make-B',()=>b.promise,value=>published.push(value));
  b.complete('correct-B');await flush();a.complete('late-A');await flush();
  assert.equal(published.at(-1)?.value,'correct-B');assert.equal(published.some(state=>state.value==='late-A'),false);
  const cleared=lookupView('',published.at(-1)!);assert.equal(cleared.pending,false);assert.equal(cleared.value,null);
  assert.equal(lookupView('make-B',published.at(-1)!).value,'correct-B');
});
test('B6 lookup failures expose retry information without leaking private details',async()=>{
  const published:LookupState<string>[]=[];
  beginLookup('key',async()=>{throw Error('SQL password=private');},value=>published.push(value));await flush();
  assert.doesNotMatch(published.at(-1)?.error??'',/SQL|password|private/);assert.equal(published.at(-1)?.pending,false);
  beginLookup('key',async()=>{throw new VehicleLookupError('Please wait',2000);},value=>published.push(value));await flush();
  assert.equal(published.at(-1)?.retryAt,2000);
  beginLookup('',async()=>'unreachable',value=>published.push(value));assert.equal(published.at(-1)?.pending,false);
});
test('B6 request cache deduplicates concurrent work, expires and stays bounded',async()=>{
  let calls=0,now=0;const pending=deferred<Response>();
  const client=makeVehicleLookupClient(async()=>{calls++;return (await pending.promise).clone();},()=>now),schema=z.object({value:z.number()});
  const first=client.load('/one',schema),second=client.load('/one',schema);assert.equal(calls,1);pending.complete(json({value:1}));
  assert.deepEqual(await first,{value:1});assert.deepEqual(await second,{value:1});assert.equal(calls,1);
  now=60001;await client.load('/one',schema);assert.equal(calls,2);
  let boundedCalls=0;const bounded=makeVehicleLookupClient(async()=>{boundedCalls++;return json({value:1});});
  for(let i=0;i<65;i++)await bounded.load('/'+i,schema);
  await bounded.load('/0',schema);assert.equal(boundedCalls,66);
  bounded.forget('/0');await bounded.load('/0',schema);assert.equal(boundedCalls,67);
});
test('B6 request retries honor Retry-After across remounts and cannot clear cooldown early',async()=>{
  let now=100,calls=0;
  const client=makeVehicleLookupClient(async()=>{calls++;return calls===1?json({},429,{'retry-after':'2'}):json({value:1});},()=>now),schema=z.object({value:z.number()});
  await assert.rejects(client.load('/rate',schema),error=>error instanceof VehicleLookupError&&error.retryAt===2100);
  client.forget('/rate');await assert.rejects(client.load('/rate',schema));assert.equal(calls,1);
  now=2101;assert.deepEqual(await client.load('/rate',schema),{value:1});assert.equal(calls,2);
  const broken=makeVehicleLookupClient(async()=>json({private:'secret'}));await assert.rejects(broken.load('/bad',schema),/options changed/);
  const offline=makeVehicleLookupClient(async()=>{throw Error('private network');});await assert.rejects(offline.load('/bad',schema),error=>error instanceof Error&&!error.message.includes('private'));
});
test('B6 browser restoration uses scoped published API data and rejects obsolete identities',async()=>{
  const client=makeVehicleLookupClient(async(url)=>{
    const text=String(url);return text.includes('applications')?json({applications:[app],groups:[{id:'group',name:'Wagon',applicationIds:[application]}]}):text.includes('makeId=')?json({models:[{id:model,name:'Vitz / Yaris',aliases:['VITZ','YARIS'],modelIds:[model,alias]}]}):json({makes:[{id:make,name:'TOYOTA'}]});
  },Date.now,async()=> 'fresh-test-proof');
  const restored=await restoreVehicleContext(vehicle,client);assert.equal(restored?.make,'TOYOTA');assert.equal(restored?.modelId,alias);
  assert.equal(await restoreVehicleContext({...vehicle,applicationId:'legacy',applicationIds:['legacy']},client),null);
  assert.equal(await restoreVehicleContext({...vehicle,applicationId:'ap_'+'e'.repeat(20),applicationIds:['ap_'+'e'.repeat(20)]},client),null);
});
test('B6 blocked local storage remains usable through cookies, but blocked cookies do not commit a draft',()=>{
  const oldWindow=Object.getOwnPropertyDescriptor(globalThis,'window'),oldDocument=Object.getOwnPropertyDescriptor(globalThis,'document');
  const target=new EventTarget(),browser={localStorage:{getItem(){throw Error('blocked');},setItem(){throw Error('blocked');},removeItem(){throw Error('blocked');}},dispatchEvent:(event:Event)=>target.dispatchEvent(event)};
  const document={cookie:''};Object.defineProperty(globalThis,'window',{value:browser,configurable:true});Object.defineProperty(globalThis,'document',{value:document,configurable:true});
  try{
    assert.equal(saveVehicleContext(vehicle),true);assert.equal(readVehicleContextFromBrowser(),null);clearVehicleContext();assert.match(document.cookie,/Max-Age=0/);
    Object.defineProperty(document,'cookie',{get:()=>'',set:()=>{},configurable:true});assert.equal(saveVehicleContext(vehicle),false);
    assert.equal(persistVehicleContextCookie({...vehicle,applicationId:undefined}),false);
    assert.equal(persistVehicleContextCookie({...vehicle,versionLabel:'x'.repeat(4000)}),false);
  }finally{
    if(oldWindow)Object.defineProperty(globalThis,'window',oldWindow);else Reflect.deleteProperty(globalThis,'window');
    if(oldDocument)Object.defineProperty(globalThis,'document',oldDocument);else Reflect.deleteProperty(globalThis,'document');
  }
});
