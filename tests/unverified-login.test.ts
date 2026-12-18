import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {makeReadAuthSession,makeAuthenticate} from '../src/application/auth';
import {makeAuthSessionRepository,makeAuthRepository} from '../src/infrastructure/auth';
import {makeAdminSessionRepository} from '../src/infrastructure/admin-session';
import {makeAuthSessionGet,requestAuthSession,makeAuthHandler} from '../src/interface/auth';
import {checkoutCustomer} from '../src/domain/checkout';
import {makeAccountOwner} from '../src/application/account';

const id='11111111-1111-4111-8111-111111111111';
const user={id,email:'qa@example.invalid',name:'QA Buyer',emailVerified:false};
function sdk(confirmed:boolean,calls:Array<{url:string;method:string;body:unknown}>){
  const client=createClient('https://fixture.supabase.co','synthetic',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async(input,init)=>{
    calls.push({url:String(input),method:init?.method??'GET',body:init?.body?JSON.parse(String(init.body)):null});
    return Response.json({id,email:user.email,email_confirmed_at:confirmed?'2026-11-11T00:00:00Z':null,confirmed_at:'2026-11-11T00:00:00Z',user_metadata:{name:user.name,email_verified:true}});
  }}});
  const getUser=client.auth.getUser.bind(client.auth);client.auth.getUser=()=>getUser('synthetic.jwt.token');
  return client;
}

test('limited auth session reports actual server email verification without claiming a customer profile',async()=>{
  const calls:Array<{url:string;method:string;body:unknown}>=[];
  const repository=makeAuthSessionRepository(async()=>sdk(false,calls));
  assert.deepEqual(await makeReadAuthSession(repository)(),{ok:true,value:user});
  assert.deepEqual(await makeReadAuthSession({current:async()=>null})(),{ok:true,value:null});
  assert.deepEqual(await makeReadAuthSession({current:async()=>{throw Error('private detail');}})(),{ok:false,error:{code:'AUTH_UNAVAILABLE'}});
  assert.ok(calls.every(call=>new URL(call.url).pathname==='/auth/v1/user'));
  const absent=createClient('https://fixture.supabase.co','synthetic',{auth:{persistSession:false,autoRefreshToken:false}});
  assert.equal(await makeAuthSessionRepository(async()=>absent).current(),null);
});

test('limited session boundary is private, validates responses and rejects cross-site reads',async t=>{
  let reads=0;
  const handler=makeAuthSessionGet(async()=>{reads++;return {ok:true,value:user};});
  assert.equal((await handler(new Request('https://shop.test/api/auth/session',{headers:{origin:'https://evil.test'}}))).status,403);
  assert.equal(reads,0);
  const response=await handler(new Request('https://shop.test/api/auth/session'));
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  assert.deepEqual(await response.json(),{session:user});
  assert.deepEqual(await requestAuthSession(async()=>Response.json({session:{...user,private:'secret'}})),{ok:true,value:user});
  for(const value of [{session:{...user,emailVerified:'true'}},{session:{...user,id:'bad'}},{session:{token:'private'}}])
    assert.equal((await requestAuthSession(async()=>Response.json(value))).ok,false);
  t.mock.timers.enable({apis:['setTimeout']});
  const hung=requestAuthSession(()=>new Promise(()=>{}));t.mock.timers.tick(8000);
  assert.equal((await hung).ok,false);
});

test('unverified session cannot initialize private account data or qualify for email-based checkout rewards',async()=>{
  let profileReads=0;
  const owner=makeAccountOwner({user:async()=>user,profile:async()=>{profileReads++;throw Error('Must not read profile');}});
  assert.deepEqual(await owner(),{ok:false,error:{code:'ACCOUNT_EMAIL_UNVERIFIED'}});assert.equal(profileReads,0);
  assert.deepEqual(checkoutCustomer(user,'delivery@example.invalid'),{email:'delivery@example.invalid',userId:null,registeredAt:undefined});
  assert.deepEqual(checkoutCustomer({...user,emailVerified:true},'different@example.invalid'),{email:user.email,userId:id,registeredAt:undefined});
  assert.deepEqual(checkoutCustomer(null,'guest@example.invalid'),{email:'guest@example.invalid',userId:null,registeredAt:undefined});
});

test('admin SDK boundary refuses even an allowlisted user until server email confirmation',async()=>{
  for(const confirmed of [false,true]){
    const repository=makeAdminSessionRepository(async()=>sdk(confirmed,[]),()=>user.email);
    assert.deepEqual(await repository.currentUser(),confirmed?{id,email:user.email}:null);
  }
});

test('unverified users cannot update account security settings and resends target only their session email',async()=>{
  const calls:Array<{url:string;method:string;body:unknown}>=[];
  const repository=makeAuthRepository(async()=>sdk(false,calls),'https://shop.test/auth/callback?next=%2Fcheckout');
  const authenticate=makeAuthenticate(repository);
  assert.deepEqual(await authenticate({action:'update',input:{name:'Changed',password:'new-secret'}}),{ok:false,error:{code:'AUTH_UNCONFIRMED'}});
  assert.equal(calls.some(call=>call.method==='PUT'),false);
  const handler=makeAuthHandler(command=>authenticate(command));
  const response=await handler(new Request('https://shop.test/api/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'resend-confirmation',email:'victim@example.invalid'})}));
  assert.deepEqual(await response.json(),{ok:true,value:'confirmation-sent'});
  const resend=calls.find(call=>new URL(call.url).pathname==='/auth/v1/resend');
  assert.ok(resend);assert.match(JSON.stringify(resend.body),/qa@example.invalid/);assert.doesNotMatch(JSON.stringify(resend.body),/victim/);
  assert.equal(new URL(resend.url).searchParams.get('redirect_to'),'https://shop.test/auth/callback?next=%2Fcheckout');
  const verifiedCalls:Array<{url:string;method:string;body:unknown}>=[];
  await makeAuthRepository(async()=>sdk(true,verifiedCalls),'https://shop.test/auth/callback').resendConfirmation();
  assert.equal(verifiedCalls.some(call=>new URL(call.url).pathname==='/auth/v1/resend'),false);
});
