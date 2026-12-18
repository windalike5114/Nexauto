import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {makeReadCustomerOrder} from '../src/application/account-orders';
import {makeCustomerOrderRepository} from '../src/infrastructure/account-orders';
import {makeCustomerOrderHandler,requestCustomerOrder,orderProgress,reorderProductHref} from '../src/interface/account-orders';
import type {AccountOwner} from '../src/domain/account';
import type {CustomerOrderDetail} from '../src/domain/account-orders';

const id='11111111-1111-4111-8111-111111111111',profileId='22222222-2222-4222-8222-222222222222';
const userId='33333333-3333-4333-8333-333333333333',other='44444444-4444-4444-8444-444444444444';
const owner:AccountOwner={user:{id:userId,email:'buyer@example.invalid',emailVerified:true,name:'Buyer'},
  profile:{id:profileId,authUserId:userId,email:'buyer@example.invalid',name:'Buyer'},context:{authUserId:userId,customerProfileId:profileId}};
const detail:CustomerOrderDetail={id,orderNumber:'NEX00050',createdAt:'2026-08-27T00:00:00Z',paymentStatus:'paid',currency:'NZD',total:20,
  items:[{sku:'NBL5001',name:'Bulb',quantity:2,unitPrice:10,lineTotal:20}],shippingAddress:['Buyer','1 Example Road'],preparation:[]};
const row={id,order_number:'NEX00050',created_at:detail.createdAt,status:'paid',customer_profile_id:profileId,email:owner.user.email,
  subtotal:'20.00',currency:'nzd',items_snapshot:{stripe:{invoice_url:'https://invoice.stripe.com/i/synthetic'}},shipping_address:{recipientName:'Buyer',line1:'1 Example Road',city:'Auckland',postcode:1010,country:'NZ'}};
const item={order_id:id,sku:'NBL5001',product_name:'Bulb',qty:2,unit_price:'10',line_total:'20'};
const sdk=(transport:typeof fetch)=>createClient('https://synthetic.supabase.co','synthetic',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:transport}});

test('customer order use case returns explicit missing and safe unavailable results',async()=>{
  assert.deepEqual(await makeReadCustomerOrder({find:async()=>detail})(id,owner),{ok:true,value:detail});
  assert.deepEqual(await makeReadCustomerOrder({find:async()=>null})(id,owner),{ok:false,error:{code:'ORDER_NOT_FOUND'}});
  assert.deepEqual(await makeReadCustomerOrder({find:async()=>{throw Error('private SQL');}})(id,owner),{ok:false,error:{code:'ORDER_UNAVAILABLE'}});
});

test('customer order repository scopes the parent and every child by owned order ID',async()=>{
  const requests:URL[]=[];
  const client=sdk(async input=>{
    const url=new URL(String(input));requests.push(url);
    if(url.pathname.endsWith('/orders'))return Response.json(row);
    if(url.pathname.endsWith('/order_items'))return Response.json([item]);
    return Response.json([{order_id:id,connector_status:'pending',admin_note:'private'}]);
  });
  const result=await makeCustomerOrderRepository(()=>client).find(id,owner);
  assert.equal(result?.total,20);assert.equal(result?.currency,'NZD');assert.deepEqual(result?.items,detail.items);
  assert(!JSON.stringify(result).includes('invoice.stripe.com'));
  assert.deepEqual(result?.shippingAddress,['Buyer','1 Example Road','Auckland 1010','NZ']);
  assert.equal(requests[0]?.searchParams.get('id'),`eq.${id}`);
  assert.equal(requests[0]?.searchParams.get('customer_profile_id'),`eq.${profileId}`);
  assert(requests.slice(1).every(url=>url.searchParams.get('order_id')===`eq.${id}`));
  assert.doesNotMatch(JSON.stringify(result),/admin_note|private|customer_profile_id|stripe_session/);
});

test('legacy access is restricted to unowned paid orders for the verified email',async()=>{
  const requests:URL[]=[];
  const client=sdk(async input=>{
    const url=new URL(String(input));requests.push(url);
    if(url.pathname.endsWith('/orders'))return Response.json(url.searchParams.has('email')?{...row,customer_profile_id:null}:null);
    return Response.json([]);
  });
  assert.equal((await makeCustomerOrderRepository(()=>client).find(id,owner))?.id,id);
  const legacy=requests[1];
  assert.equal(legacy?.searchParams.get('customer_profile_id'),'is.null');
  assert.equal(legacy?.searchParams.get('email'),'eq.buyer@example.invalid');
  assert.equal(legacy?.searchParams.get('status'),'in.(paid,refunded)');
  const missing=makeCustomerOrderRepository(()=>sdk(async()=>Response.json(null)));
  assert.equal(await missing.find(id,owner),null);
});

test('forged parent ownership, legacy identities and cross-order children are rejected',async()=>{
  const invalidParents=[{...row,id:other},{...row,customer_profile_id:other}];
  for(const invalid of invalidParents)await assert.rejects(()=>makeCustomerOrderRepository(()=>sdk(async()=>Response.json(invalid))).find(id,owner));
  for(const invalid of [{...row,customer_profile_id:null,email:'other@example.invalid'},{...row,customer_profile_id:null,status:'pending'},row]){
    const client=sdk(async input=>Response.json(new URL(String(input)).searchParams.has('email')?invalid:null));
    await assert.rejects(()=>makeCustomerOrderRepository(()=>client).find(id,owner));
  }
  const client=sdk(async input=>Response.json(String(input).includes('/orders?')?row:String(input).includes('/order_items?')?[{...item,order_id:other}]:[]));
  await assert.rejects(()=>makeCustomerOrderRepository(()=>client).find(id,owner),/Invalid order lines/);
});

test('stored invoice URLs are excluded from order details even when a legacy snapshot contains one',async()=>{
  for(const url of ['javascript:alert(1)','http://invoice.stripe.com/i/x','https://invoice.stripe.com.evil.test/x','https://user:password@invoice.stripe.com/i/x']){
    const client=sdk(async input=>Response.json(String(input).includes('/orders?')?{...row,items_snapshot:{stripe:{invoice_url:url}}}:[]));
    assert(!JSON.stringify(await makeCustomerOrderRepository(()=>client).find(id,owner)).includes('invoiceUrl'));
  }
});

test('customer order endpoint enforces session, actor, origin and UUID before repository access',async()=>{
  let reads=0;
  const handler=makeCustomerOrderHandler({owner:async expected=>expected===other?{ok:false,error:{code:'ACCOUNT_CHANGED'}}:{ok:true,value:owner},
    repository:{find:async()=>{reads++;return detail;}}});
  const context={params:Promise.resolve({id})};
  const call=(headers:HeadersInit={},params=context)=>handler(new Request(`https://shop.test/api/account/orders/${id}`,{headers}),params);
  assert.equal((await call({'X-Account-User':other})).status,409);
  assert.equal((await call({Origin:'https://evil.test'})).status,403);
  assert.equal((await call({}, {params:Promise.resolve({id:'bad'})})).status,400);assert.equal(reads,0);
  const response=await call({'X-Account-User':userId});assert.equal(response.status,200);assert.equal(reads,1);
  assert.equal(response.headers.get('cache-control'),'private, no-store');assert.equal((await response.json()).data.id,id);
  const guest=makeCustomerOrderHandler({owner:async()=>({ok:false,error:{code:'ACCOUNT_UNAUTHENTICATED'}}),repository:{find:async()=>{throw Error('must not read');}}});
  assert.equal((await guest(new Request('https://shop.test/api/account/orders/'+id),context)).status,401);
});

test('customer order endpoint maps missing and storage failures without disclosing private errors',async()=>{
  for(const missing of [true,false]){
    const handler=makeCustomerOrderHandler({owner:async()=>({ok:true,value:owner}),repository:{find:async()=>{if(missing)return null;throw Error('private SQL');}}});
    const response=await handler(new Request('https://shop.test/api/account/orders/'+id),{params:Promise.resolve({id})});
    assert.equal(response.status,missing?404:503);const body=await response.json();
    assert.equal(body.ok,false);assert.equal(body.error.code,missing?'ORDER_NOT_FOUND':'ORDER_UNAVAILABLE');assert.doesNotMatch(JSON.stringify(body),/private SQL/);
  }
});

test('customer order client validates replies, selected order and current account precondition',async()=>{
  const result=await requestCustomerOrder(id,userId,{transport:async(url,init)=>{
    assert.equal(url,'/api/account/orders/'+id);assert.equal(new Headers(init?.headers).get('X-Account-User'),userId);
    assert.equal(init?.cache,'no-store');assert.equal(init?.credentials,'same-origin');
    return Response.json({ok:true,data:{...detail,private:'secret'}});
  }});
  assert.deepEqual(result,{ok:true,value:detail});
  for(const data of [{...detail,id:other},{...detail,total:'20'}]){
    assert.equal((await requestCustomerOrder(id,userId,{transport:async()=>Response.json({ok:true,data})})).ok,false);
  }
  let calls=0;const transport:typeof fetch=async()=>{calls++;throw Error('network');};
  assert.equal((await requestCustomerOrder('bad',userId,{transport})).ok,false);
  assert.equal((await requestCustomerOrder(id,'bad',{transport})).ok,false);assert.equal(calls,0);
  assert.equal((await requestCustomerOrder(id,userId,{transport})).ok,false);
  for(const status of [401,404,409,503])assert.equal((await requestCustomerOrder(id,userId,{transport:async()=>Response.json({}, {status})})).ok,false);
});

test('reorder selects current products without copying historical prices or silently changing a cart',()=>{
  assert.deepEqual(reorderProductHref('NBP1537&price=0'),{pathname:'/shop',query:{q:'NBP1537&price=0'}});
  assert.doesNotMatch(orderProgress(detail),/delivered|shipped/i);
  assert.equal(orderProgress({...detail,preparation:['packed']}),'Packed for dispatch');
  assert.equal(orderProgress({...detail,preparation:['fulfilled']}),'Order preparation complete');
  assert.equal(orderProgress({...detail,preparation:['selected']}),'Preparing order');
  for(const paymentStatus of ['refunded','cancelled','failed','pending'])assert.notEqual(orderProgress({...detail,paymentStatus}),orderProgress(detail));
});

