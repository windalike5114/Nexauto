import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {makeAccountOwner} from '../src/application/account';
import {makeAccountReadRepository,makeAccountProfileRepository,makeAccountOwnerRepository} from '../src/infrastructure/account';
import {makeAddressHandlers,importAccountAddresses} from '../src/interface/addresses';
import type {AccountUser,AccountProfile,CustomerAddressRepository} from '../src/domain/account';

const userId='11111111-1111-4111-8111-111111111111';
const profileId='22222222-2222-4222-8222-222222222222';
const otherId='33333333-3333-4333-8333-333333333333';
const user:AccountUser={id:userId,email:'Buyer@Example.invalid',emailVerified:true,name:'Buyer'};
const profile:AccountProfile={id:profileId,authUserId:userId,email:'buyer@example.invalid',name:'Buyer'};
const sdk=(transport:typeof fetch)=>createClient('http://127.0.0.1:54321','synthetic',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:transport}});

test('account owner rejects changed actors and unconfirmed emails before profile writes',async()=>{
  let writes=0;
  const read=makeAccountOwner({user:async()=>user,profile:async()=>{writes++;return profile;}});
  assert.deepEqual(await read(otherId),{ok:false,error:{code:'ACCOUNT_CHANGED'}});
  assert.equal(writes,0);
  for(const change of [{emailVerified:false},{email:null}]){
    assert.deepEqual(await makeAccountOwner({user:async()=>({...user,...change}),profile:async()=>{writes++;return profile;}})(),
      {ok:false,error:{code:'ACCOUNT_EMAIL_UNVERIFIED'}});
  }
  assert.equal(writes,0);
  for(const change of [{authUserId:otherId},{email:'other@example.invalid'}]){
    assert.deepEqual(await makeAccountOwner({user:async()=>user,profile:async()=>({...profile,...change})})(),
      {ok:false,error:{code:'ORDER_CLAIM_EMAIL_MISMATCH'}});
  }
  assert.equal((await read(userId)).ok,true);
});

test('SDK account identity requires server-confirmed email instead of user metadata flags',async()=>{
  const client=sdk(async()=>Response.json({id:userId,email:user.email,email_confirmed_at:null,confirmed_at:'2026-10-28T00:00:00Z',
    user_metadata:{email_verified:true,email_confirmed_at:'2026-10-28',name:'Buyer'}}));
  // Explicit JWT avoids relying on a locally stored session in this transport test.
  const getUser=client.auth.getUser.bind(client.auth);
  client.auth.getUser=()=>getUser('synthetic.jwt.token');
  const account=await makeAccountOwnerRepository(async()=>client,async()=>profile).user();
  assert.equal(account?.emailVerified,false);
  assert.equal(account?.name,'Buyer');
});

test('address HTTP rejects stale account preconditions before any repository operation',async()=>{
  let profileWrites=0,reads=0;
  const owner=makeAccountOwner({user:async()=>user,profile:async()=>{profileWrites++;return profile;}});
  const repository:CustomerAddressRepository={
    list:async()=>{reads++;return [];},
    create:async()=>{throw Error('unexpected');},update:async()=>{throw Error('unexpected');},
    delete:async()=>{throw Error('unexpected');},setDefault:async()=>{throw Error('unexpected');},
    importLegacy:async()=>{throw Error('unexpected');},
  };
  const handler=makeAddressHandlers({owner,repository});
  const response=await handler.GET(new Request('https://shop.test/api/account/addresses',{headers:{'X-Account-User':otherId}}));
  assert.equal(response.status,409);assert.equal(profileWrites,0);assert.equal(reads,0);
  assert.equal((await handler.GET(new Request('https://shop.test/api/account/addresses',{headers:{Origin:'https://attacker.test'}}))).status,403);
  assert.equal((await handler.GET(new Request('https://shop.test/api/account/addresses',{headers:{'X-Account-User':userId}}))).status,200);
  assert.equal(reads,1);
});

test('legacy address import preserves full fields and batches every request under the same actor',async()=>{
  const addresses=Array.from({length:27},(_,index)=>({recipientName:`Buyer ${index}`,phone:'021000000',line1:`${index} Example Road`,line2:'Unit 2',city:'Auckland',postcode:1010,country:'NZ'}));
  const sizes:number[]=[];
  const transport:typeof fetch=async(_url,init)=>{
    assert.equal(new Headers(init?.headers).get('X-Account-User'),userId);
    const body=JSON.parse(String(init?.body));sizes.push(body.addresses.length);
    assert.equal(body.addresses[0].phone,'021000000');assert.equal(body.addresses[0].line2,'Unit 2');assert.equal(body.addresses[0].postcode,1010);
    return Response.json({addresses:[],imported:body.addresses.length,skipped:0,invalid:0});
  };
  assert.deepEqual(await importAccountAddresses(addresses,{userId,transport}),{ok:true,value:{addresses:[],imported:27,skipped:0,invalid:0}});
  assert.deepEqual(sizes,[25,2]);
  let batch=0;
  const failed=await importAccountAddresses(addresses,{userId,transport:async()=>++batch===1?
    Response.json({addresses:[],imported:25,skipped:0,invalid:0}):Response.json({error:'Account changed.'},{status:409})});
  assert.equal(failed.ok,false);assert.equal(batch,2);assert.equal(addresses.length,27);
});

test('account order SDK queries enforce ownership and preserve raw domain data',async()=>{
  const requests:URL[]=[];
  const orderId='44444444-4444-4444-8444-444444444444';
  const client=sdk(async input=>{
    const url=new URL(String(input));requests.push(url);
    if(url.pathname.endsWith('/orders'))return Response.json(url.searchParams.has('email')?[]:[{id:orderId,subtotal:'39.90',status:'paid',
      created_at:'2026-10-28T00:00:00Z',items_snapshot:{order_number:'NEX123'},customer_profile_id:profileId}]);
    if(url.pathname.endsWith('/order_items'))return Response.json([{order_id:orderId,product_name:'Blade',sku:'B16',qty:2}]);
    return Response.json([]);
  });
  const orders=await makeAccountReadRepository(()=>client).orders(profileId,' Buyer@Example.invalid ');
  assert.equal(orders[0]?.orderNumber,'NEX123');assert.equal(orders[0]?.total,39.9);
  assert.deepEqual(orders[0]?.items,[{name:'Blade',sku:'B16',quantity:2}]);
  const owned=requests.find(url=>url.searchParams.get('customer_profile_id')===`eq.${profileId}`);
  assert.equal(owned?.searchParams.get('status'),'neq.pending');
  const legacy=requests.find(url=>url.searchParams.has('email'));
  assert.equal(legacy?.searchParams.get('customer_profile_id'),'is.null');
  assert.equal(legacy?.searchParams.get('email'),'eq.buyer@example.invalid');
  assert.equal(legacy?.searchParams.get('status'),'in.(paid,refunded)');
  const invalid=sdk(async()=>Response.json([{id:orderId,subtotal:10,status:'paid',created_at:'2026-10-28T00:00:00Z',items_snapshot:{},customer_profile_id:otherId}]));
  await assert.rejects(()=>makeAccountReadRepository(()=>invalid).orders(profileId,user.email??''),/Invalid owned order/);
});

test('profile SDK writes normalize verified identity and decode rows instead of asserting provider data',async()=>{
  let calls=0;
  const client=sdk(async(_input,init)=>{
    calls++;const body=JSON.parse(String(init?.body));assert.equal(body.auth_user_id,userId);assert.equal(body.email,'buyer@example.invalid');
    return Response.json({id:profileId,auth_user_id:userId,email:'buyer@example.invalid',name:'Buyer'});
  });
  assert.deepEqual(await makeAccountProfileRepository(()=>client).upsert(user),profile);
  await assert.rejects(()=>makeAccountProfileRepository(()=>client).upsert({...user,emailVerified:false}),/Verified email/);
  assert.equal(calls,1);
  await assert.rejects(()=>makeAccountProfileRepository(()=>sdk(async()=>Response.json({id:'forged'}))).upsert(user));
});
