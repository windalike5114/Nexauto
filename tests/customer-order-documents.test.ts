import test from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';
import {createClient} from '@supabase/supabase-js';
import {stripeDocumentUrl,emptyOrderDocuments,type CustomerOrderPayment,type CustomerOrderDocumentProvider} from '../src/domain/account-orders';
import type {AccountOwner} from '../src/domain/account';
import {makeReadCustomerOrderDocuments} from '../src/application/account-orders';
import {makeStripeOrderDocumentProvider} from '../src/infrastructure/order-documents';
import {makeCustomerOrderDocumentRepository} from '../src/infrastructure/account-orders';
import {makeCustomerOrderDocumentHandler,requestCustomerOrderDocuments} from '../src/interface/account-orders';

const id='11111111-1111-4111-8111-111111111111',profileId='22222222-2222-4222-8222-222222222222';
const userId='33333333-3333-4333-8333-333333333333',other='44444444-4444-4444-8444-444444444444';
const owner:AccountOwner={user:{id:userId,email:'buyer@example.invalid',emailVerified:true,name:null},
  profile:{id:profileId,authUserId:userId,email:'buyer@example.invalid',name:null},context:{authUserId:userId,customerProfileId:profileId}};
const payment:CustomerOrderPayment={orderId:id,paymentStatus:'paid',email:'buyer@example.invalid',totalMinor:2000,currency:'nzd',
  sessionId:'cs_test_session',paymentIntentId:'pi_payment',invoiceId:null};
const invoice={id:'in_invoice',currency:'nzd',amount_paid:2000,status:'paid',metadata:{order_id:id},
  hosted_invoice_url:'https://invoice.stripe.com/i/example',invoice_pdf:'https://pay.stripe.com/invoice/example/pdf'};
const intent={id:'pi_payment',currency:'nzd',amount_received:2000,status:'succeeded',metadata:{},
  latest_charge:{id:'ch_charge',payment_intent:'pi_payment',paid:true,receipt_url:'https://pay.stripe.com/receipts/payment/example'}};
const session={id:'cs_test_session',amount_total:2000,currency:'nzd',payment_status:'paid',metadata:{order_id:id},
  customer_details:{email:'buyer@example.invalid'},invoice:null,payment_intent:intent};
const provider=(transport:typeof fetch)=>makeStripeOrderDocumentProvider(()=>new Stripe('sk_test_synthetic',{
  maxNetworkRetries:0,httpClient:Stripe.createFetchHttpClient(transport),
}));

test('Stripe document URL policy restricts protocol, credentials, port and document host',()=>{
  for(const kind of ['invoice','pdf','receipt']){
    const parse=(value:string|null|undefined)=>kind==='invoice'?stripeDocumentUrl(value,'invoice'):kind==='pdf'?stripeDocumentUrl(value,'pdf'):stripeDocumentUrl(value,'receipt');
    for(const url of [null,undefined,'','bad','javascript:alert(1)','http://invoice.stripe.com/i','https://invoice.stripe.com.evil.test/i',
      'https://user:password@invoice.stripe.com/i','https://invoice.stripe.com:444/i'])assert.equal(parse(url),null);
  }
  assert.equal(stripeDocumentUrl(invoice.hosted_invoice_url,'invoice'),invoice.hosted_invoice_url);
  assert.equal(stripeDocumentUrl(invoice.invoice_pdf,'pdf'),invoice.invoice_pdf);
  assert.equal(stripeDocumentUrl('https://receipt.stripe.com/r/example','receipt'),'https://receipt.stripe.com/r/example');
  assert.equal(stripeDocumentUrl(intent.latest_charge.receipt_url,'receipt'),intent.latest_charge.receipt_url);
  assert.equal(stripeDocumentUrl('https://invoice.stripe.com/i/pdf','pdf'),'https://invoice.stripe.com/i/pdf');
  assert.equal(stripeDocumentUrl('https://pay.stripe.com/r/example','invoice'),null);
});

test('document use case authorizes ownership and paid status before calling Stripe',async()=>{
  let calls=0;const service:CustomerOrderDocumentProvider={read:async()=>{calls++;return emptyOrderDocuments();}};
  assert.deepEqual(await makeReadCustomerOrderDocuments({findPayment:async()=>null},service)(id,owner),{ok:false,error:{code:'ORDER_NOT_FOUND'}});
  assert.deepEqual(await makeReadCustomerOrderDocuments({findPayment:async()=>({...payment,paymentStatus:'pending'})},service)(id,owner),{ok:true,value:emptyOrderDocuments()});
  assert.equal(calls,0);
  for(const paymentStatus of ['paid','refunded'])assert.equal((await makeReadCustomerOrderDocuments({findPayment:async()=>({...payment,paymentStatus})},service)(id,owner)).ok,true);
  assert.equal(calls,2);
  const failure={ok:false,error:{code:'ORDER_DOCUMENTS_UNAVAILABLE'}};
  assert.deepEqual(await makeReadCustomerOrderDocuments({findPayment:async()=>{throw Error('private SQL');}},service)(id,owner),failure);
  assert.deepEqual(await makeReadCustomerOrderDocuments({findPayment:async()=>payment},{read:async()=>{throw Error('private Stripe key');}})(id,owner),failure);
});

test('owned document references are read from the stored order, never a client-supplied Stripe ID',async()=>{
  const client=createClient('https://synthetic.supabase.co','synthetic',{global:{fetch:async input=>{
    const url=new URL(String(input));assert.equal(url.searchParams.get('id'),`eq.${id}`);assert.equal(url.searchParams.get('customer_profile_id'),`eq.${profileId}`);
    return Response.json({id,order_number:'NEX1',created_at:'2026-11-06T00:00:00Z',customer_profile_id:profileId,email:payment.email,
      status:'paid',subtotal:'20',currency:'NZD',items_snapshot:{stripe:{invoice_id:'in_invoice',invoice_url:'https://evil.test'}},shipping_address:null,
      stripe_session_id:payment.sessionId,stripe_payment_intent_id:payment.paymentIntentId});
  }}});
  assert.deepEqual(await makeCustomerOrderDocumentRepository(()=>client).findPayment(id,owner),{...payment,invoiceId:'in_invoice'});
});

test('Stripe checkout document read expands existing invoice and provides the original invoice PDF',async()=>{
  const paths:string[]=[];
  const result=await provider(async(input,init)=>{
    const url=new URL(String(input));paths.push(url.pathname);assert.equal(init?.method,'GET');
    assert(url.searchParams.getAll('expand[0]').includes('invoice'));
    return Response.json({...session,invoice});
  }).read(payment);
  assert.deepEqual(result,{invoiceUrl:invoice.hosted_invoice_url,invoicePdfUrl:invoice.invoice_pdf,receiptUrl:null});
  assert.equal(paths.length,1);
});

test('Stripe payment receipt is taken from the expanded successful PaymentIntent charge',async()=>{
  assert.deepEqual(await provider(async()=>Response.json(session)).read(payment),{invoiceUrl:null,invoicePdfUrl:null,receiptUrl:intent.latest_charge.receipt_url});
  assert.deepEqual(await provider(async()=>Response.json({...session,payment_status:'unpaid'})).read(payment),emptyOrderDocuments());
  assert.deepEqual(await provider(async()=>Response.json({...session,payment_intent:null})).read({...payment,paymentIntentId:null}),emptyOrderDocuments());
});

test('unexpanded Stripe references are retrieved with GET and never create or send documents',async()=>{
  const paths:string[]=[];
  const result=await provider(async(input,init)=>{
    const path=new URL(String(input)).pathname;paths.push(path);assert.equal(init?.method,'GET');
    if(path.includes('/checkout/'))return Response.json({...session,invoice:'in_invoice',payment_intent:'pi_payment'});
    if(path.includes('/invoices/'))return Response.json({...invoice,hosted_invoice_url:null,invoice_pdf:null});
    return Response.json(intent);
  }).read(payment);
  assert.equal(result.receiptUrl,intent.latest_charge.receipt_url);assert.equal(paths.length,3);
  assert(paths.every(path=>!path.includes('/charges/')));
  const direct=await provider(async()=>Response.json(intent)).read({...payment,sessionId:null});
  assert.equal(direct.receiptUrl,intent.latest_charge.receipt_url);
  const directInvoice=await provider(async()=>Response.json(invoice)).read({...payment,sessionId:null,paymentIntentId:null,invoiceId:invoice.id});
  assert.equal(directInvoice.invoicePdfUrl,invoice.invoice_pdf);
  let calls=0;assert.deepEqual(await provider(async()=>{calls++;throw Error('must not call');}).read({...payment,sessionId:null,paymentIntentId:null}),emptyOrderDocuments());assert.equal(calls,0);
});

test('mismatched Stripe sessions, payment identities, amount, currency and customers fail closed',async()=>{
  for(const change of [{id:'cs_test_other'},{metadata:{order_id:other}},{amount_total:1},{currency:'usd'},{customer_details:{email:'other@example.invalid'}}]){
    await assert.rejects(()=>provider(async()=>Response.json({...session,...change})).read(payment));
  }
  await assert.rejects(()=>provider(async()=>Response.json(session)).read({...payment,paymentIntentId:'pi_other'}));
  await assert.rejects(()=>provider(async()=>Response.json({...session,invoice})).read({...payment,invoiceId:'in_other'}));
  await assert.rejects(()=>provider(async()=>Response.json({...session,payment_intent:{...intent,latest_charge:{...intent.latest_charge,payment_intent:'pi_other'}}})).read(payment));
  await assert.rejects(()=>provider(async()=>Response.json({...session,payment_intent:{...intent,id:'pi_other'}})).read({...payment,paymentIntentId:null}));
  await assert.rejects(()=>provider(async()=>Response.json({...session,invoice:{...invoice,metadata:{order_id:other}}})).read(payment));
  await assert.rejects(()=>provider(async()=>Response.json({...invoice,metadata:{}})).read({...payment,sessionId:null,paymentIntentId:null,invoiceId:invoice.id}));
});

test('unsafe, absent or unpaid Stripe document links never become customer links',async()=>{
  const invalidIntent={...intent,latest_charge:{...intent.latest_charge,receipt_url:'https://evil.test'}};
  assert.deepEqual(await provider(async()=>Response.json({...session,payment_intent:invalidIntent})).read(payment),emptyOrderDocuments());
  for(const change of [{status:'processing'},{latest_charge:null},{latest_charge:{...intent.latest_charge,paid:false}},{latest_charge:{...intent.latest_charge,payment_intent:{id:'pi_payment'},receipt_url:null}}]){
    assert.deepEqual(await provider(async()=>Response.json({...intent,...change})).read({...payment,sessionId:null}),emptyOrderDocuments());
  }
  await assert.rejects(()=>provider(async()=>Response.json({...intent,latest_charge:'ch_unexpanded'})).read({...payment,sessionId:null}));
  assert.deepEqual(await provider(async()=>Response.json({...session,invoice:{...invoice,status:'open'},payment_intent:null})).read({...payment,paymentIntentId:null}),emptyOrderDocuments());
});

test('document HTTP enforces session and actor and maps Stripe errors without exposing private messages',async()=>{
  let calls=0;
  const handler=makeCustomerOrderDocumentHandler({owner:async expected=>expected===other?{ok:false,error:{code:'ACCOUNT_CHANGED'}}:{ok:true,value:owner},
    repository:{findPayment:async()=>payment},provider:{read:async()=>{calls++;throw Error('sk_live_private_error');}}});
  const context={params:Promise.resolve({id})};
  const request=(headers:HeadersInit={})=>new Request('https://shop.test/api/account/orders/'+id+'/documents',{headers});
  assert.equal((await handler(request({'X-Account-User':other}),context)).status,409);
  assert.equal((await handler(request({Origin:'https://evil.test'}),context)).status,403);
  assert.equal((await handler(request(),{params:Promise.resolve({id:'bad'})})).status,400);assert.equal(calls,0);
  const response=await handler(request({'X-Account-User':userId}),context);assert.equal(response.status,503);
  assert.equal(response.headers.get('cache-control'),'private, no-store');const body=await response.json();assert.equal(body.error.code,'ORDER_DOCUMENTS_UNAVAILABLE');assert.doesNotMatch(JSON.stringify(body),/sk_live_private/);
  const missing=makeCustomerOrderDocumentHandler({owner:async()=>({ok:true,value:owner}),repository:{findPayment:async()=>null},provider:{read:async()=>{throw Error('must not call');}}});
  assert.equal((await missing(request(),context)).status,404);
});

test('document client validates Stripe-only links and actor while stripping provider internals',async()=>{
  const docs={invoiceUrl:null,invoicePdfUrl:null,receiptUrl:intent.latest_charge.receipt_url};
  const result=await requestCustomerOrderDocuments(id,userId,{transport:async(url,init)=>{
    assert.equal(url,`/api/account/orders/${id}/documents`);assert.equal(new Headers(init?.headers).get('X-Account-User'),userId);
    assert.equal(init?.cache,'no-store');return Response.json({ok:true,data:{...docs,client_secret:'private'}});
  }});assert.deepEqual(result,{ok:true,value:docs});
  for(const value of [{...docs,receiptUrl:'https://evil.test'},{}])assert.equal((await requestCustomerOrderDocuments(id,userId,{transport:async()=>Response.json({ok:true,data:value})})).ok,false);
  for(const status of [401,409,503])assert.equal((await requestCustomerOrderDocuments(id,userId,{transport:async()=>Response.json({}, {status})})).ok,false);
  assert.equal((await requestCustomerOrderDocuments('bad',userId)).ok,false);
  assert.equal((await requestCustomerOrderDocuments(id,'bad')).ok,false);
  assert.equal((await requestCustomerOrderDocuments(id,userId,{transport:async()=>{throw Error('network');}})).ok,false);
});
