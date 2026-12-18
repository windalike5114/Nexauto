import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { authErrorCode,normalizeAuthError,type AuthRepository } from '../src/domain/auth';
import { makeAuthenticate } from '../src/application/auth';
import { makeAuthRepository } from '../src/infrastructure/auth';
import { makeAuthHandler,requestAuthentication,hasProjectSessionCookie } from '../src/interface/auth';
import { makeRestoreSavedVehicle } from '../src/application/vehicle-selection';
import type { VehicleApplication,VehicleRepository } from '../src/domain/vehicle';

const repository:AuthRepository={signIn:async()=>{},signUp:async()=>({signedIn:false}),reset:async()=>{},resendConfirmation:async()=>{},update:async()=>{},signOut:async()=>{}};
const post=(body:unknown,headers:Record<string,string>={})=>new Request('https://shop.test/api/auth',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});

test('checkout detects only its own project session cookies, including SSR chunks',()=>{
  const url='https://current-project.supabase.co';
  for(const cookie of ['sb-current-project-auth-token=value','other=1; sb-current-project-auth-token.0=part; sb-current-project-auth-token.1=part']){
    assert.equal(hasProjectSessionCookie(cookie,url),true);
  }
  for(const cookie of [null,'','sb-other-project-auth-token=value','note=sb-current-project-auth-token','sb-current-project-auth-token-other=value','sb-current-project-auth-token.x=value']){
    assert.equal(hasProjectSessionCookie(cookie,url),false);
  }
  assert.equal(hasProjectSessionCookie('sb-127-auth-token.0=value','http://127.0.0.1:55442'),true);
  assert.equal(hasProjectSessionCookie('sb-current-project-auth-token=value','invalid'),false);
});

test('authentication use cases expose explicit outcomes and preserve confirmation-required registration',async()=>{
  const calls:string[]=[];
  const authenticate=makeAuthenticate({...repository,signIn:async input=>{calls.push(input.email);},reset:async email=>{calls.push(email);},update:async input=>{calls.push(input.name);},signOut:async()=>{calls.push('out');}});
  assert.deepEqual(await authenticate({action:'sign-in',input:{email:'a',password:'p'}}),{ok:true,value:'signed-in'});
  assert.deepEqual(await authenticate({action:'sign-up',input:{name:null,email:'a',password:'p'}}),{ok:true,value:'confirmation-required'});
  assert.deepEqual(await authenticate({action:'reset-password',input:{email:'b'}}),{ok:true,value:'reset-sent'});
  assert.deepEqual(await authenticate({action:'update',input:{name:'new'}}),{ok:true,value:'updated'});
  assert.deepEqual(await authenticate({action:'sign-out'}),{ok:true,value:'signed-out'});
  assert.deepEqual(calls,['a','b','new','out']);
  assert.deepEqual(await makeAuthenticate({...repository,signUp:async()=>({signedIn:true})})({action:'sign-up',input:{name:null,email:'a',password:'p'}}),{ok:true,value:'signed-in'});
});

test('authentication classifies provider failures without returning credentials or internal messages',async()=>{
  const cases:Array<[unknown,string]>=[[{status:429},'AUTH_RATE_LIMITED'],[{message:'too many attempts'},'AUTH_RATE_LIMITED'],['invalid credentials','AUTH_CREDENTIALS'],
    ['email not confirmed','AUTH_UNCONFIRMED'],[{code:'user_already_exists'},'AUTH_EXISTS'],['already exists','AUTH_EXISTS'],['weak password','AUTH_WEAK_PASSWORD'],
    ['invalid email','AUTH_EMAIL'],['error sending confirmation email','AUTH_EMAIL_DELIVERY'],[null,'AUTH_UNAVAILABLE'],[45,'AUTH_UNAVAILABLE'],['','AUTH_UNAVAILABLE']];
  for(const [error,code] of cases)assert.equal(authErrorCode(error),code);
  assert.equal(normalizeAuthError({name:5,status:'private',code:3,message:''}).message,'Authentication request failed.');
  const result=await makeAuthenticate({...repository,signIn:async()=>{throw Error('private token secret');}})({action:'sign-in',input:{email:'a',password:'secret'}});
  assert.deepEqual(result,{ok:false,error:{code:'AUTH_UNAVAILABLE'}});
  assert.doesNotMatch(JSON.stringify(result),/token|secret/);
});

test('authentication HTTP validates origin, content type, bounded JSON and input before any provider call',async()=>{
  let calls=0;
  const handler=makeAuthHandler(async(command,origin)=>{calls++;assert.equal(origin,'https://shop.test');assert.equal(command.action,'sign-up');return {ok:true,value:'confirmation-required'};});
  const input={action:'sign-up',input:{name:' Frank ',email:' Buyer@Example.invalid ',password:'secret1',confirmPassword:'secret1'}};
  assert.equal((await handler(post(input,{origin:'https://attacker.test'}))).status,403);
  assert.equal((await handler(post(input,{'sec-fetch-site':'cross-site'}))).status,403);
  assert.equal((await handler(post(input,{'Content-Type':'text/plain'}))).status,415);
  assert.equal((await handler(post({...input,input:{...input.input,confirmPassword:'other'}}))).status,400);
  assert.equal((await handler(post({value:'x'.repeat(17000)}))).status,413);
  assert.equal((await handler(new Request('https://shop.test/api/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:'{'}))).status,400);
  assert.equal(calls,0);
  const response=await handler(post(input));assert.equal(response.status,200);assert.equal(calls,1);
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  assert.deepEqual(await response.json(),{ok:true,value:'confirmation-required'});
});

test('authentication HTTP and client share safe errors without token responses',async()=>{
  for(const [code,status] of [['AUTH_RATE_LIMITED',429],['AUTH_CREDENTIALS',400],['AUTH_UNAVAILABLE',503]]){
    const handler=makeAuthHandler(async()=>({ok:false,error:{code:authErrorCode(code==='AUTH_RATE_LIMITED'?{status:429}:code==='AUTH_CREDENTIALS'?'invalid login':'private')}}));
    const response=await handler(post({action:'sign-in',input:{email:'buyer@example.invalid',password:'secret'}}));
    assert.equal(response.status,status);assert.doesNotMatch(await response.text(),/private|secret/);
  }
  const result=await requestAuthentication({action:'sign-out'},async(url,init)=>{assert.equal(url,'/api/auth');assert.equal(init?.credentials,'same-origin');return Response.json({ok:true,value:'signed-out',token:'private'});});
  assert.deepEqual(result,{ok:true,value:'signed-out'});
  assert.equal((await requestAuthentication({},async()=>Response.json({private:'provider detail'}))).ok,false);
  assert.equal((await requestAuthentication({},async()=>{throw Error('secret');})).ok,false);
});

test('authentication repository injects SDK transport and keeps callback and metadata out of authorization',async()=>{
  const calls:Array<{url:string;body:Record<string,unknown>}>=[];
  const client=createClient('http://127.0.0.1:54321','synthetic',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async(url,init)=>{
    calls.push({url:String(url),body:JSON.parse(String(init?.body ?? '{}'))});
    return Response.json({id:'11111111-1111-4111-8111-111111111111',email:'buyer@example.invalid'});
  }}});
  const auth=makeAuthRepository(async()=>client,'https://shop.test/auth/callback?next=%2Faccount');
  assert.deepEqual(await auth.signUp({name:'Buyer',email:'buyer@example.invalid',password:'secret1'}),{signedIn:false});
  assert.equal(new URL(calls[0]?.url ?? '').searchParams.get('redirect_to'),'https://shop.test/auth/callback?next=%2Faccount');
  assert.deepEqual(calls[0]?.body.data,{name:'Buyer'});
  await auth.reset('buyer@example.invalid');assert.equal(calls.length,2);
});

test('saved account vehicle recovery requires exact application membership and supports maintained model aliases',async()=>{
  const application:VehicleApplication={id:'exact',seriesId:'series',seriesName:'NZE161',powertrainId:'power',engine:'1.5L Petrol',variantId:'variant',variantName:'Sedan',bodyStyle:'Sedan',driveType:'FWD',vehicleClass:'Passenger'};
  const port:Pick<VehicleRepository,'makes'|'models'|'applications'>={makes:async()=>[{id:'make',name:'TOYOTA'}],models:async()=>[{id:'model',name:'Corolla',aliases:['Corolla Axio'],modelIds:['model']}],applications:async()=>[application]};
  const saved={make:' toyota ',model:'COROLLA AXIO',year:2017,applicationId:'exact'};
  const result=await makeRestoreSavedVehicle(port)(saved);
  assert.equal(result.ok&&result.value.applicationId,'exact');assert.equal(result.ok&&result.value.model,'Corolla');
  for(const change of [{make:'unknown'},{model:'unknown'},{applicationId:'forged'}])assert.deepEqual(await makeRestoreSavedVehicle(port)({...saved,...change}),{ok:false,error:{code:'SAVED_VEHICLE_NOT_FOUND'}});
  assert.deepEqual(await makeRestoreSavedVehicle({...port,makes:async()=>{throw Error('secret');}})(saved),{ok:false,error:{code:'SAVED_VEHICLE_UNAVAILABLE'}});
});
