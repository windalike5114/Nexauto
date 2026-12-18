import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { makeProtectVehicleRequest } from '../src/application/vehicle-security';
import { vehicleProofBinding, type VehicleProtectionInput, type VehicleRateLimitStore } from '../src/domain/vehicle-security';
import { makeRedisVehicleLimiter, makeTurnstileVerifier, vehicleNetworkIdentity } from '../src/infrastructure/ratelimit';
import { makeVehicleSecurityGuard } from '../src/interface/vehicle-security';
import { createApplicationsHandler, createLegacyVehicleHandler } from '../src/interface/vehicle';
import { makeVehicleLookup } from '../src/application/vehicle';
import { makeVehicleLookupClient } from '../src/interface/vehicle-client';

const makeId='mk_ab011d303da690a90f41',modelId='md_4d92dbd55bf5bd59b16f';
const binding=vehicleProofBinding(makeId,modelId,'2026');
const input:VehicleProtectionInput={endpoint:'applications',networkKey:'a'.repeat(64),ip:'203.0.113.1',hostname:'nexautoparts.co.nz',token:'fresh-proof',binding};
const allowed={allowed:true,remaining:29,retryAfter:0};
const shared=async()=>({headers:new Headers({'Cache-Control':'private, no-store'}),response:null});
const request=(query='',headers:Record<string,string>={})=>new Request(`https://nexautoparts.co.nz/api/vehicles/applications?makeId=${makeId}&modelId=${modelId}&year=2026${query}`,{headers});
function limiter():VehicleRateLimitStore {
  const counts=new Map<string,number>();
  return {async consume(endpoint,key){const count=(counts.get(endpoint+key)??0)+1;counts.set(endpoint+key,count);return {allowed:count<=30,remaining:Math.max(0,30-count),retryAfter:count>30?60:0};}};
}
function guard(rates=limiter(),verify=async(token:string)=>token.startsWith('valid-')) {
  return makeVehicleSecurityGuard({shared,identity:async()=>({ip:input.ip,networkKey:input.networkKey}),
    protect:makeProtectVehicleRequest({rates,tokens:{verify:proof=>verify(proof.token)}})});
}
const lookup=()=>makeVehicleLookup({makes:async()=>[{id:makeId,name:'TOYOTA'}],models:async()=>[{id:modelId,name:'Corolla',aliases:[],modelIds:[modelId]}],
  years:async()=>[2026],applications:async()=>[]});

test('vehicle protection leaves makes unlimited and rejects missing proof before stores',async()=>{
  const fail=async()=>{throw Error('must not run');};
  const protect=makeProtectVehicleRequest({rates:{consume:fail},tokens:{verify:fail}});
  assert.deepEqual(await protect({...input,endpoint:'makes'}),{ok:true,value:null});
  assert.deepEqual(await protect({...input,token:null}),{ok:false,error:{code:'INVALID_TOKEN',retryAfter:0}});
  assert.equal(binding,`${makeId}_${modelId}_2026`);
});
test('vehicle protection separates rate denial, invalid proof and unavailable dependencies',async()=>{
  let verified=0;
  const denied=makeProtectVehicleRequest({rates:{consume:async()=>({...allowed,allowed:false,retryAfter:17})},tokens:{verify:async()=>{verified++;return true;}}});
  assert.deepEqual(await denied(input),{ok:false,error:{code:'RATE_LIMITED',retryAfter:17}});assert.equal(verified,0);
  const invalid=makeProtectVehicleRequest({rates:{consume:async()=>allowed},tokens:{verify:async()=>false}});
  assert.deepEqual(await invalid(input),{ok:false,error:{code:'INVALID_TOKEN',retryAfter:0}});
  for(const stage of ['store','token']){
    const protect=makeProtectVehicleRequest({rates:{consume:async()=>{if(stage==='store')throw Error('private');return allowed;}},tokens:{verify:async()=>{throw Error('private');}}});
    assert.deepEqual(await protect(input),{ok:false,error:{code:'SECURITY_UNAVAILABLE',retryAfter:10}});
  }
});
test('TC-1/2/3: applications gate precedes data reads and accepts header or query proof',async()=>{
  const security=guard();let reads=0;
  const repository=lookup();
  const handler=createApplicationsHandler({...repository,applications:async()=>{reads++;return {ok:true,value:{applications:[]}};}},security('applications'),()=>2026);
  for(const [query,headers]of [['',{}],['&token=invalid_token_123',{}],['&token=valid-one&token=valid-two',{}],['&token=valid-one',{'x-turnstile-token':'valid-two'}]]){
    const response=await handler(request(query,headers));assert.equal(response.status,403);assert.equal((await response.json()).error.code,'INVALID_TOKEN');
  }
  assert.equal(reads,0);
  for(const value of [request('&token=valid-query'),request('',{'x-turnstile-token':'valid-header'})]){
    const response=await handler(value);assert.equal(response.status,200);assert.deepEqual(await response.json(),{ok:true,data:{applications:[],groups:[]}});
    assert.match(response.headers.get('cache-control')??'',/no-store/);
  }
  assert.equal(reads,2);
});
test('TC-4: request 31 is rejected before token validation and before application reads',async()=>{
  let verified=0,reads=0;
  const security=guard(limiter(),async()=>{verified++;return true;});
  const handler=createApplicationsHandler({...lookup(),applications:async()=>{reads++;return {ok:true,value:{applications:[]}};}},security('applications'),()=>2026);
  for(let count=1;count<=31;count++){
    const response=await handler(request('',{'x-turnstile-token':`valid-fresh-${count}`}));assert.equal(response.status,count<=30?200:429);
    if(count===31){assert.equal(response.headers.get('retry-after'),'60');assert.equal((await response.json()).error.code,'RATE_LIMITED');}
  }
  assert.equal(reads,30);assert.equal(verified,30);
});
test('TC-5/6: normal four-step flow works and fifty makes calls do not consume limits',async()=>{
  const security=guard(),queries=lookup();
  for(let count=0;count<50;count++)assert.equal((await createLegacyVehicleHandler('makes',queries,security('makes'))(new Request('https://nexautoparts.co.nz/api/vehicles/makes'))).status,200);
  for(const [kind,query]of [['models',`makeId=${makeId}`],['years',`makeId=${makeId}&modelId=${modelId}`]]){
    if(kind!=='models'&&kind!=='years')throw Error('Invalid fixture');
    const response=await createLegacyVehicleHandler(kind,queries,security(kind))(new Request(`https://nexautoparts.co.nz/api/vehicles/${kind}?${query}`));
    assert.equal(response.status,200);assert.equal((await response.json()).ok,true);
  }
  assert.equal((await createApplicationsHandler(queries,security('applications'),()=>2026)(request('&token=valid-normal'))).status,200);
});
test('endpoint windows are independent, and shared quota errors retain uniform envelopes and Retry-After',async()=>{
  const security=guard();
  for(let count=0;count<30;count++)assert.equal((await security('models')(request())).response,null);
  assert.equal((await security('models')(request())).response?.status,429);
  assert.equal((await security('years')(request())).response,null);
  for(const body of [{error:'Slow down',code:'VEHICLE_QUOTA_EXCEEDED'},{error:'Slow down'},{}]){
    const secured=makeVehicleSecurityGuard({identity:async()=>({ip:input.ip,networkKey:input.networkKey}),
      protect:makeProtectVehicleRequest({rates:limiter(),tokens:{verify:async()=>true}}),
      shared:async()=>({headers:new Headers({'Retry-After':'9'}),response:Response.json(body,{status:429})})});
    const response=(await secured('years')(request())).response;assert(response);assert.equal(response.status,429);
    assert.equal(response.headers.get('retry-after'),'9');assert.equal((await response.json()).ok,false);
  }
});
test('identity failure is closed with safe uniform 503, while makes never requires identity',async()=>{
  const security=makeVehicleSecurityGuard({identity:async()=>{throw Error('private');},shared,
    protect:makeProtectVehicleRequest({rates:limiter(),tokens:{verify:async()=>true}})});
  assert.equal((await security('makes')(request())).response,null);
  const response=(await security('models')(request())).response;assert(response);assert.equal(response.status,503);
  assert.equal(response.headers.get('retry-after'),'10');assert.doesNotMatch(await response.text(),/private/);
});
test('siteverify checks hostname, action and selected vehicle binding; provider rejects replay',async()=>{
  const used=new Set<string>();let calls=0;
  const verifier=makeTurnstileVerifier(()=>({secret:'real-secret',hostnames:['nexautoparts.co.nz'],production:true}),async(url,init)=>{
    calls++;assert.equal(String(url),'https://challenges.cloudflare.com/turnstile/v0/siteverify');
    const params=new URLSearchParams(String(init?.body));assert.equal(params.get('secret'),'real-secret');assert.equal(params.get('remoteip'),input.ip);
    const token=params.get('response')??'';const fresh=!used.has(token);used.add(token);
    return Response.json({success:fresh,hostname:token==='host'?'elsewhere.test':input.hostname,action:token==='action'?'login':'vehicle_applications',cdata:token==='binding'?'other':binding});
  });
  assert.equal(await verifier.verify({...input,token:'one'}),true);
  assert.equal(await verifier.verify({...input,token:'one'}),false);
  for(const token of ['host','action','binding'])assert.equal(await verifier.verify({...input,token}),false);
  assert.equal(await verifier.verify({...input,token:'',hostname:'elsewhere.test'}),false);assert.equal(calls,5);
});
test('siteverify never falls open on malformed, unavailable or production dummy configurations',async()=>{
  for(const configuration of [{secret:undefined,hostnames:[input.hostname],production:true},
    {secret:'real',hostnames:[],production:true},{secret:'real',hostnames:['localhost'],production:true},
    {secret:'1x0000000000000000000000000000000AA',hostnames:[input.hostname],production:true}]){
    await assert.rejects(makeTurnstileVerifier(()=>configuration).verify({...input,token:'one'}),/unavailable/);
  }
  const configuration=()=>({secret:'real',hostnames:[input.hostname],production:true});
  for(const body of [{success:false,'error-codes':['internal-error']},{success:'yes'}]){
    await assert.rejects(makeTurnstileVerifier(configuration,async()=>Response.json(body)).verify({...input,token:'one'}));
  }
  await assert.rejects(makeTurnstileVerifier(configuration,async()=>new Response('',{status:503})).verify({...input,token:'one'}));
  const verifier=makeTurnstileVerifier(configuration,async()=>Response.json({success:true}));
  assert.equal(await verifier.verify({...input,token:'x'.repeat(2049)}),false);
  assert.equal(await verifier.verify({...input,token:'one'}),false);
  const local=makeTurnstileVerifier(()=>({secret:'1x0000000000000000000000000000000AA',hostnames:['localhost'],production:false}),async()=>Response.json({success:true,hostname:'example.com'}));
  assert.equal(await local.verify({...input,hostname:'localhost',token:'XXXX.DUMMY.TOKEN.XXXX'}),true);
});
test('Redis limiter uses one atomic Lua command, bounded replies and opaque per-endpoint keys',async()=>{
  let calls=0;
  const configuration=()=>({url:'https://redis.example.test',token:'private-token',namespace:'nexauto:test'});
  const store=makeRedisVehicleLimiter(configuration,async(url,init)=>{
    calls++;assert.equal(new URL(String(url)).protocol,'https:');const command=JSON.parse(String(init?.body));
    assert.equal(command[0],'EVAL');assert.match(command[1],/redis.call\('TIME'\)/);assert.match(command[1],/ZREMRANGEBYSCORE/);
    assert.equal(command[3],`nexauto:test:models:${input.networkKey}`);assert(!String(init?.body).includes(input.ip));
    return Response.json({result:calls===1?[1,29,0]:[0,0,17]});
  });
  assert.deepEqual(await store.consume('models',input.networkKey),allowed);
  assert.deepEqual(await store.consume('models',input.networkKey),{allowed:false,remaining:0,retryAfter:17});
  for(const config of [{url:undefined,token:'x',namespace:'test'},{url:'http://unsafe.test',token:'x',namespace:'test'},
    {url:'https://user:password@unsafe.test',token:'x',namespace:'test'},{url:configuration().url,token:'x',namespace:'bad space'}]){
    await assert.rejects(makeRedisVehicleLimiter(()=>config).consume('models',input.networkKey));
  }
  await assert.rejects(store.consume('models','raw-ip'));
  await assert.rejects(makeRedisVehicleLimiter(configuration,async()=>Response.json({result:[1,99,0]})).consume('years',input.networkKey));
  await assert.rejects(makeRedisVehicleLimiter(configuration,async()=>new Response('',{status:500})).consume('years',input.networkKey));
});
test('IP identity ignores forged Cloudflare headers and supports explicit loopback tests',async()=>{
  const signingSecret='s'.repeat(40);
  const local=await vehicleNetworkIdentity(request(),{signingSecret,production:false});assert.equal(local.ip,'127.0.0.1');assert.match(local.networkKey,/^[a-f0-9]{64}$/);
  const identity=await vehicleNetworkIdentity(request('',{'cf-connecting-ip':'203.0.113.99','x-forwarded-for':'203.0.113.2'}),{signingSecret,originSecret:'a'.repeat(64),production:true});
  assert.equal(identity.ip,'203.0.113.2');
  await assert.rejects(vehicleNetworkIdentity(request('',{'x-forwarded-for':'203.0.113.2, 1.1.1.1'}),{signingSecret,production:true}));
});
test('browser client deduplicates token acquisition, sends header only and gets a fresh proof after retry',async()=>{
  let proofs=0,calls=0;
  const url=`/api/vehicles/applications?makeId=${makeId}&modelId=${modelId}&year=2026`;
  const client=makeVehicleLookupClient(async(actual,init)=>{
    calls++;assert.equal(String(actual),url);assert.equal(new Headers(init?.headers).get('x-turnstile-token'),`fresh-${proofs}`);
    return calls===1?Response.json({ok:false,error:{code:'INVALID_TOKEN'}},{status:403}):Response.json({ok:true,data:{value:1}});
  },Date.now,async()=>`fresh-${++proofs}`);
  await assert.rejects(client.load(url,z.object({value:z.number()})));
  const values=await Promise.all([client.load(url,z.object({value:z.number()})),client.load(url,z.object({value:z.number()}))]);
  assert.deepEqual(values,[{value:1},{value:1}]);assert.equal(proofs,2);assert.equal(calls,2);
});
