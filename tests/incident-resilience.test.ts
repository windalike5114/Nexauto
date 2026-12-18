import test from 'node:test';
import assert from 'node:assert/strict';
import {NextRequest} from 'next/server';
import {createClient} from '@supabase/supabase-js';
import {sessionRefreshRequired,authStorageChanged} from '../src/domain/auth';
import {cataloguePagePolicy} from '../src/domain/quota';
import {updateSession} from '../src/infrastructure/di/session-middleware';
import {makeSiteAnalyticsRepository} from '../src/infrastructure/site-analytics';
import {readWelcomeReward} from '../src/application/account';
import {makeWelcomeRewardGet,requestWelcomeReward} from '../src/interface/account';

test('welcome rewards read only identity and eligibility, without loading profiles or claiming orders',async t=>{
  t.mock.method(Date,'now',()=>Date.parse('2026-10-01T12:00:00Z'));
  const user={id:'11111111-1111-4111-8111-111111111111',email:'buyer@example.invalid',emailVerified:true,name:null,registeredAt:'2026-10-01T00:00:00Z'};
  let reads=0;
  const used=async()=>{reads++;return false;};
  assert.deepEqual(await readWelcomeReward({user:async()=>null,used}),{ok:true,value:{userId:null,email:null,status:'guest'}});
  for(const patch of [{email:null},{emailVerified:false},{registeredAt:'2026-11-15T00:00:00Z'}]){
    const result=await readWelcomeReward({user:async()=>({...user,...patch}),used});
    assert(result.ok);assert.equal(result.value.status,'unavailable');
  }
  assert.equal(reads,0);
  const available=await readWelcomeReward({user:async()=>user,used});
  assert(available.ok);assert.equal(available.value.status,'available');assert.equal(reads,1);
  const redeemed=await readWelcomeReward({user:async()=>user,used:async()=>true});
  assert(redeemed.ok);assert.equal(redeemed.value.status,'used');
  assert.equal((await readWelcomeReward({user:async()=>{throw Error('Unavailable');},used})).ok,false);
});

test('reward endpoint and client validate same-origin data and preserve private responses',async()=>{
  const reward={userId:null,email:null,status:'guest'};
  const endpoint=makeWelcomeRewardGet(()=>readWelcomeReward({user:async()=>null,used:async()=>false}));
  const response=await endpoint(new Request('https://shop.test/api/account/reward',{headers:{referer:'https://shop.test/'}}));
  assert.equal(response.status,200);assert.match(response.headers.get('cache-control')??'',/private.*no-store/);
  assert.equal((await endpoint(new Request('https://shop.test/api/account/reward',{headers:{origin:'https://other.test'}}))).status,403);
  assert.deepEqual(await requestWelcomeReward(async()=>Response.json({reward})),{ok:true,value:reward});
  for(const transport of [async()=>Response.json({reward:{email:'invalid'}}),async()=>Response.json({error:'offline'},{status:503}),async()=>{throw Error('Offline');}])assert.equal((await requestWelcomeReward(transport)).ok,false);
  const unavailable=makeWelcomeRewardGet(()=>readWelcomeReward({user:async()=>{throw Error('Offline');},used:async()=>false}));
  assert.equal((await unavailable(new Request('https://shop.test/api/account/reward',{headers:{referer:'https://shop.test/'}}))).status,503);
});

test('saved vehicles protect personalized data without gating static assets and unrelated pages',()=>{
  for(const path of ['/','/specials']){
    assert.equal(cataloguePagePolicy(path,true).guarded,true);
    assert.equal(cataloguePagePolicy(path,false).guarded,false);
  }
  for(const path of ['/shop','/parts','/wipers/WPFP1426'])assert.equal(cataloguePagePolicy(path,false).guarded,true);
  for(const path of ['/contact','/shipping','/campaigns/black-friday-2026/font.ttf','/api/site-analytics'])assert.equal(cataloguePagePolicy(path,true).guarded,false);
});

test('analytics and public assets do not trigger middleware session checks; protected routes retain them',async()=>{
  for(const path of ['/api/site-analytics','/api/marketing/capi','/campaigns/font.ttf','/_next/static/chunk.js']){
    assert.equal(sessionRefreshRequired(path),false);
    let calls=0;
    const response=await updateSession(new NextRequest('https://shop.test'+path),{url:'http://127.0.0.1:54321',key:'synthetic',transport:async()=>{calls++;throw Error('Unexpected provider call');}});
    assert.equal(response.status,200);assert.equal(calls,0);
  }
  for(const path of ['/account','/checkout','/admin','/api/auth/session','/api/account','/api/site-analytics-other'])assert.equal(sessionRefreshRequired(path),true);
});

test('a stuck session service cannot hold middleware open or mutate cookies after the deadline',async()=>{
  const user={id:'11111111-1111-4111-8111-111111111111',aud:'authenticated',role:'authenticated',email:'buyer@example.invalid',app_metadata:{},user_metadata:{}};
  const expiry=Math.floor(Date.now()/1000)-60;
  const jwt=[Buffer.from('{"alg":"HS256"}').toString('base64url'),Buffer.from(JSON.stringify({sub:user.id,exp:expiry})).toString('base64url'),'synthetic'].join('.');
  const session={access_token:jwt,refresh_token:'synthetic-refresh',token_type:'bearer',expires_in:3600,expires_at:expiry,user};
  const request=new NextRequest('https://shop.test/account',{headers:{cookie:'sb-127-auth-token=base64-'+Buffer.from(JSON.stringify(session)).toString('base64url')}});
  let signal:AbortSignal|null|undefined;
  let release:(response:Response)=>void=()=>{};
  const pending=new Promise<Response>(resolve=>{release=resolve;});
  const start=performance.now();
  const response=await updateSession(request,{url:'http://127.0.0.1:54321',key:'synthetic',timeoutMs:40,transport:async(_input,init)=>{signal=init?.signal;return pending;}});
  assert(performance.now()-start<1000);assert(signal?.aborted);
  const cookies=response.cookies.getAll();
  release(Response.json({...session,expires_at:expiry+7200}));
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.deepEqual(response.cookies.getAll(),cookies);
});

test('only explicit cross-tab authentication changes refresh account rewards',()=>{
  assert.equal(authStorageChanged('nexauto:auth-changed'),true);
  for(const key of [null,'nexauto-cart','nexauto-analytics-visit','nexauto:marketing','other'])assert.equal(authStorageChanged(key),false);
});

test('duplicate behaviour and checkout events are ignored atomically instead of generating constraint errors',async()=>{
  const preferences:string[]=[];
  const database=createClient('http://127.0.0.1:54321','synthetic',{global:{fetch:async(_input,init)=>{
    preferences.push(new Headers(init?.headers).get('prefer')??'');
    return new Response(null,{status:201});
  }}});
  const repository=makeSiteAnalyticsRepository(()=>database);
  const id='11111111-1111-4111-8111-111111111111';
  await repository.recordBrowser({id,visitId:id,pageId:id,name:'page_view',path:'/',channel:'direct',device:'desktop'});
  await repository.recordCheckout({id:'provider:synthetic',visitId:null,orderId:null,name:'payment_expired',reason:null});
  assert.equal(preferences.length,2);
  assert(preferences.every(value=>value.includes('resolution=ignore-duplicates')));
});
