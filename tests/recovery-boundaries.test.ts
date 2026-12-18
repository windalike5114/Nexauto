import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRecoveryAccess,makeRecoveryHandlers,type RecoveryActions} from '../src/interface/recovery';
import {makeStripeWebhookHandler} from '../src/interface/webhooks';
import {retryOrderConfirmationEmail} from '../lib/application/email';
import {compareOrderPayment,type ReconciliationOrder,type ReconciliationStripeSession} from '../lib/domain/reconciliation';
import type {OrderEmailRetryRepository,RetryableOrderEmail} from '../lib/domain/email';
import {stripeWebhookDecoders} from '../lib/infrastructure/stripe';
import {processStripeEvent} from '../lib/application/webhooks';
import {WebhookApplicationError,type StripeWebhookDependencies} from '../lib/domain/webhooks';

const uuid='11111111-1111-4111-8111-111111111111';
const post=(body:unknown,headers:Record<string,string>={})=>new Request('https://shop.test/internal',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer synthetic',...headers},body:JSON.stringify(body)});
function actions(overrides:Partial<RecoveryActions>={}):RecoveryActions {
  return {authorize:makeRecoveryAccess(()=> 'synthetic'),paymentsReady:()=>true,listWebhooks:async()=>({ok:true,value:[]}),
    retryWebhook:async()=>({ok:true,value:{received:true,status:'processed'}}),retryEmail:async()=>({ok:true,value:{status:'sent',emailEventId:uuid}}),
    reconcile:async()=>({ok:true,value:{status:'matched'}}),audit:async()=>{},...overrides};
}
test('recovery authenticates before actions and rejects malformed, ambiguous or oversized input',async()=>{
  let calls=0;
  const handlers=makeRecoveryHandlers(actions({retryWebhook:async()=>{calls++;return {ok:true,value:{received:true,status:'processed'}};}}));
  assert.equal((await handlers.webhooksPOST(post({stripeEventId:'evt_one'},{Authorization:'Bearer wrong'}))).status,401);
  for(const input of [{},{stripeEventId:4},{stripeEventId:'evt_one',stripeEventIds:['evt_two']},{stripeEventIds:Array(11).fill('evt_one')},{stripeEventIds:['untrusted']}])
    assert.equal((await handlers.webhooksPOST(post(input))).status,400);
  assert.equal((await handlers.webhooksPOST(post({stripeEventId:'evt_one'},{'Content-Type':'text/plain'}))).status,415);
  assert.equal((await handlers.webhooksPOST(post({extra:'x'.repeat(66000)}))).status,413);
  assert.equal(calls,0);
  const response=await handlers.webhooksPOST(post({stripeEventIds:['evt_one','evt_two']}));
  assert.equal(response.status,200);assert.equal(calls,2);assert.match(response.headers.get('cache-control')??'',/private.*no-store/);
  assert.deepEqual(await response.json(),{processed:2,results:[{stripeEventId:'evt_one',status:'processed'},{stripeEventId:'evt_two',status:'processed'}]});
});

test('email recovery supports one claimed queue entry and explicit valid order batches with audit records',async()=>{
  const sent:Array<string|undefined>=[],audited:string[]=[];
  const handlers=makeRecoveryHandlers(actions({retryEmail:async input=>{sent.push(input.orderId);return {ok:true,value:{status:'sent',emailEventId:uuid}};},audit:async event=>{audited.push(event.entityId??'');}}));
  assert.equal((await handlers.emailsPOST(post({}))).status,200);
  assert.equal((await handlers.emailsPOST(post({orderIds:[uuid]}))).status,200);
  assert.deepEqual(sent,[undefined,uuid]);assert.deepEqual(audited,[uuid,uuid]);
  assert.equal((await handlers.emailsPOST(post({orderId:'bad'}))).status,400);
  assert.equal((await handlers.emailsPOST(post({orderId:uuid,orderIds:[uuid]}))).status,400);
});

test('recovery provider failures are safe and reconciliation requires validated identity',async()=>{
  const failed=makeRecoveryHandlers(actions({paymentsReady:()=>false}));
  assert.equal((await failed.reconciliationPOST(post({orderId:uuid}))).status,503);
  const handlers=makeRecoveryHandlers(actions({listWebhooks:async()=>({ok:false,error:new WebhookApplicationError('INFRASTRUCTURE_RETRYABLE','secret',true)}),
    reconcile:async()=>({ok:false,error:{code:'RECONCILIATION_UNAVAILABLE'}})}));
  assert.equal((await handlers.reconciliationPOST(post({}))).status,400);
  assert.equal((await handlers.reconciliationPOST(post({orderId:'bad'}))).status,400);
  const response=await handlers.reconciliationPOST(post({orderId:uuid}));assert.equal(response.status,503);
  const listed=await handlers.webhooksGET(new Request('https://shop.test/internal',{headers:{Authorization:'Bearer synthetic'}}));
  assert.equal(listed.status,503);assert.doesNotMatch(await listed.text(),/secret/);
});

const claim:RetryableOrderEmail={emailEventId:uuid,dedupeKey:'synthetic',attemptCount:1,order:{orderId:uuid,orderNumber:'NEX1',email:'buyer@example.invalid',
  customerName:'Buyer',subtotal:20,total:20,currency:'nzd',items:[],vehicle:null,shippingAddress:{},billingAddress:{}}};
function emailRepository(overrides:Partial<OrderEmailRetryRepository>={}):OrderEmailRetryRepository {
  return {claimRetryableOrderConfirmation:async()=>claim,markRetrySent:async()=>{},markRetryFailed:async()=>{},...overrides};
}
test('email retry injects delivery, records success and returns safe failures without sending twice',async()=>{
  let deliveries=0,marked=0;
  const sender={send:async(value:RetryableOrderEmail)=>{assert.equal(value.emailEventId,uuid);deliveries++;}};
  assert.deepEqual(await retryOrderConfirmationEmail({orderId:uuid},{repository:emailRepository({markRetrySent:async()=>{marked++;}}),sender}),
    {ok:true,value:{status:'sent',emailEventId:uuid}});assert.equal(deliveries,1);assert.equal(marked,1);
  const failures:boolean[]=[];
  const failed=await retryOrderConfirmationEmail({},{repository:emailRepository({markRetryFailed:async input=>{failures.push(input.retryable);}}),
    sender:{send:async()=>{throw Error('private token');}}});
  assert.equal(failed.ok,false);assert.deepEqual(failures,[true]);assert.doesNotMatch(JSON.stringify(failed),/private token/);
  const unavailable=await retryOrderConfirmationEmail({},{repository:emailRepository({claimRetryableOrderConfirmation:async()=>{throw Error('private');}}),sender});
  assert.equal(!unavailable.ok&&unavailable.error.code,'EMAIL_RETRY_INFRASTRUCTURE');assert.equal(deliveries,1);
});

test('reconciliation compares provider identities and completion before reporting a match',()=>{
  const order:ReconciliationOrder={id:uuid,status:'paid',subtotal:20,currency:'nzd',stripeSessionId:'cs_test_one',stripePaymentIntentId:'pi_one'};
  const session:ReconciliationStripeSession={id:'cs_test_one',status:'complete',paymentStatus:'paid',amountTotalMinor:2000,currency:'nzd',paymentIntentId:'pi_one'};
  assert.equal(compareOrderPayment(order,session).status,'matched');
  for(const change of [{id:'cs_test_other'},{paymentIntentId:'pi_other'},{amountTotalMinor:1},{currency:'usd'}])assert.equal(compareOrderPayment(order,{...session,...change}).status,'mismatch');
  assert.equal(compareOrderPayment(order,{...session,status:'open'}).status,'manual_review_required');
  assert.equal(compareOrderPayment(order,{...session,status:'expired'}).status,'expired');
  assert.equal(compareOrderPayment({...order,status:'pending'},{...session,paymentStatus:'unpaid'}).status,'pending');
});

test('signed webhook HTTP bounds raw payload, verifies signature before processing and keeps technical details private',async()=>{
  let calls=0;
  const handler=makeStripeWebhookHandler({configured:()=>true,verify:()=>({id:'evt_one',type:'synthetic',data:{object:{}}}),
    process:async()=>{calls++;return {ok:false,error:new WebhookApplicationError('INFRASTRUCTURE_RETRYABLE','secret',true)};}});
  assert.equal((await handler(post({}))).status,400);
  assert.equal(calls,0);
  const response=await handler(post({},{'stripe-signature':'synthetic'}));assert.equal(response.status,503);assert.equal(calls,1);assert.doesNotMatch(await response.text(),/secret/);
  assert.equal((await handler(post({data:'x'.repeat(1048576)},{'stripe-signature':'synthetic'}))).status,413);
});

test('webhook claim and completion outages remain retryable and malformed provider objects fail closed',async()=>{
  const deps:StripeWebhookDependencies={decoders:stripeWebhookDecoders,events:{claimEvent:async()=>({claimStatus:'claimed',eventId:'row',currentStatus:'processing'}),completeEvent:async()=>{}},
    orders:{findOrderByStripeIdentifiers:async()=>null,finalisePaidOrder:async()=>claim.order,markCheckoutExpired:async()=>{},markPaymentFailed:async()=>{}},
    customers:{enrichFromFinalisedOrder:async()=>{}},emails:{sendOrderConfirmation:async()=> 'sent',sendNewOrderAlert:async()=> 'sent'},logger:{info(){},error(){}}};
  const command={id:'evt_one',type:'checkout.session.completed',data:{object:{id:'cs_test_one',object:'checkout.session',metadata:{order_id:42}}}};
  const invalid=await processStripeEvent(command,deps);assert.equal(invalid.ok&&invalid.value.status,'failed_terminal');
  const outage=await processStripeEvent({...command,type:'synthetic'},{...deps,events:{...deps.events,completeEvent:async()=>{throw Error('secret');}}});
  assert.equal(!outage.ok&&outage.error.retryable,true);
  const unclaimed=await processStripeEvent(command,{...deps,events:{...deps.events,claimEvent:async()=>{throw Error('secret');}}});
  assert.equal(!unclaimed.ok&&unclaimed.error.code,'INFRASTRUCTURE_RETRYABLE');
  assert.equal(stripeWebhookDecoders.intent({id:'pi_one',object:'payment_intent',last_payment_error:{message:42}}),null);
});
