import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import Stripe from 'stripe';
import {
  createAdminOrderRepository,createAdminOrderDetailRepository,createAdminCustomerDetailRepository,
  createSupabaseStripeWebhookEventRepository,createSupabaseWebhookRecoveryRepository,
  createPaymentReconciliationRepository,createSupabaseOrderFinalisationRepository,
  createSupabaseOrderEmailRetryRepository,createSupabaseOrderEmailService,
} from '../lib/infrastructure/supabase';
import {makeProductReader,makeBulbReader,makeWiperReader} from '../src/infrastructure/storefront-read';
import {createSupabaseCheckoutProductRepository} from '../lib/infrastructure/supabase/checkout-product.repository';
import type {FinalisedOrder} from '../lib/domain/orders';
import type {CheckoutCatalogue} from '../lib/domain/checkout';
import type {CartItem} from '../src/domain/storefront';
import {makeAccountAddressRepository} from '../src/infrastructure/account';
import type {AuditEvent} from '../src/domain/audit';

function database(reply:(url:URL,method:string)=>unknown){
  const client=createClient('http://127.0.0.1:54321','synthetic',{auth:{persistSession:false,autoRefreshToken:false},
    global:{fetch:async(input,init)=>Response.json(reply(new URL(input instanceof Request?input.url:String(input)),init?.method??'GET'),
      {headers:{'Content-Range':'0-0/1'}})}});
  return ()=>client;
}
const orderRow={id:'order-1',order_number:'NEX001',email:null,customer_name:null,customer_profile_id:null,
  subtotal:'49.99',currency:'nzd',status:'paid',created_at:'2026-10-29T00:00:00Z',updated_at:null,
  stripe_session_id:'cs_test',stripe_payment_intent_id:null,shipping_address:null,billing_address:null,items_snapshot:{items:[]}};
const order:FinalisedOrder={orderId:'order-1',orderNumber:'NEX001',email:'buyer@example.invalid',customerName:null,
  subtotal:49.99,total:49.99,currency:'nzd',items:[],vehicle:null,shippingAddress:{},billingAddress:{}};

test('address changes produce a real audit record without customer address contents',async()=>{
  const addressId='44444444-4444-4444-8444-444444444444',profileId='22222222-2222-4222-8222-222222222222';
  const input={label:'Home',recipientName:'Buyer',company:null,phone:null,line1:'1 Private Street',line2:null,suburb:null,
    city:'Auckland',region:null,postcode:'1010',country:'NZ',isDefaultShipping:true} satisfies Parameters<ReturnType<typeof makeAccountAddressRepository>['create']>[1];
  const row={id:addressId,customer_profile_id:profileId,label:input.label,recipient_name:input.recipientName,
    company:null,phone:null,line1:input.line1,line2:null,suburb:null,city:input.city,region:null,postcode:input.postcode,
    country:'NZ',is_default_shipping:true,created_at:'2026-10-29T00:00:00Z',updated_at:'2026-10-29T00:00:00Z'};
  const events:AuditEvent[]=[],context={authUserId:'11111111-1111-4111-8111-111111111111',customerProfileId:profileId};
  const repo=makeAccountAddressRepository(database(url=>{assert.ok(url.pathname.endsWith('/rpc/create_customer_address'));return row;}),{write:async event=>{events.push(event);}});
  assert.equal((await repo.create(context,input)).id,addressId);assert.equal(events.length,1);
  assert.equal(events[0]?.eventType,'customer_address_created');assert.equal(events[0]?.actorId,context.authUserId);
  assert.equal(events[0]?.metadata?.initiator,'customer');assert.equal(JSON.stringify(events).includes(input.line1),false);
  const warnings:unknown[]=[];const original=console.warn;console.warn=(...args:unknown[])=>{warnings.push(args);};
  try{
    const unavailable=makeAccountAddressRepository(database(()=>row),{write:async()=>{throw Error('private database error');}});
    assert.equal((await unavailable.create(context,input)).id,addressId);
    assert.equal(warnings.length,1);assert.equal(JSON.stringify(warnings).includes('private database error'),false);
  }finally{console.warn=original;}
});

test('admin list decodes numeric amounts and rejects malformed order identities',async()=>{
  let row:unknown=orderRow;
  const repo=createAdminOrderRepository({database:database(url=>{
    assert.equal(url.searchParams.get('status'),'in.(paid,refunded)');return [row];
  })});
  const query={page:1,pageSize:20,sort:'created_desc'} satisfies Parameters<typeof repo.listOrders>[0]['query'];
  assert.equal((await repo.listOrders({query})).rows[0]?.subtotal,49.99);
  row={...orderRow,id:23};await assert.rejects(repo.listOrders({query}));
});

test('attention emails decode exactly the selected columns',async()=>{
  const repo=createAdminOrderRepository({database:database(url=>url.pathname.endsWith('email_events')?
    [{order_id:'order-1',dedupe_key:'order_confirmation:order-1'}]:[])});
  assert.deepEqual([...await repo.listAttentionOrderIds({stalePendingBefore:'2026-10-28T00:00:00Z'})],['order-1']);
});

test('admin detail reads injected storage and refuses malformed detail records',async()=>{
  let row:unknown=orderRow;
  const repo=createAdminOrderDetailRepository({database:database(url=>url.pathname.endsWith('/orders')?row:[])});
  assert.equal((await repo.loadOrderDetail('order-1')).order?.subtotal,49.99);
  row={...orderRow,currency:42};await assert.rejects(repo.loadOrderDetail('order-1'));
});

test('admin customer read preserves read-only boundaries and validates profile responses',async()=>{
  let row:unknown={id:'profile-1',auth_user_id:null,email:'buyer@example.invalid',name:null,
    created_at:'2026-10-29',updated_at:'2026-10-29'};
  const repo=createAdminCustomerDetailRepository({database:database((url,method)=>{
    assert.equal(method,'GET');return url.pathname.endsWith('/customer_profiles')?row:[];
  })});
  assert.equal((await repo.loadCustomerDetail('profile-1')).profile?.email,'buyer@example.invalid');
  row={id:5};await assert.rejects(repo.loadCustomerDetail('profile-1'));
});

test('webhook claim validates RPC outcomes before acknowledging ownership',async()=>{
  let row:unknown={claim_status:'claimed',event_id:'evt-1',current_status:'processing'};
  const repo=createSupabaseStripeWebhookEventRepository({database:database(()=>[row])});
  const input={stripeEventId:'evt_test',eventType:'checkout.session.completed',processingLeaseMinutes:10};
  assert.equal((await repo.claimEvent(input)).claimStatus,'claimed');
  row={claim_status:'invented',event_id:'evt-1',current_status:'processing'};
  await assert.rejects(repo.claimEvent(input));
});

test('webhook recovery validates timestamps, counts, and retryable states',async()=>{
  let row:unknown={id:'event-1',stripe_event_id:'evt_test',event_type:'checkout.session.completed',
    status:'failed_retryable',attempt_count:2,last_attempted_at:null,error_summary:null};
  const repo=createSupabaseWebhookRecoveryRepository({database:database(url=>url.searchParams.has('stripe_event_id')?row:[row])});
  assert.equal((await repo.listRecoverableWebhookEvents({limit:10}))[0]?.attemptCount,2);
  assert.equal((await repo.canRetryWebhookEvent('evt_test')).ok,true);
  row={status:'failed_retryable',attempt_count:-1,last_attempted_at:null};
  await assert.rejects(repo.canRetryWebhookEvent('evt_test'));
  await assert.rejects(repo.listRecoverableWebhookEvents({limit:10}));
});

test('reconciliation validates both SDK boundaries with a synthetic Stripe transport',async()=>{
  let row:unknown=orderRow,session:unknown={id:'cs_test',status:'complete',payment_status:'paid',amount_total:4999,currency:'nzd',payment_intent:{id:'pi_test'}};
  const stripe=new Stripe('sk_test_synthetic',{httpClient:Stripe.createFetchHttpClient(async()=>Response.json(session))});
  const repo=createPaymentReconciliationRepository({database:database(()=>row),stripe});
  assert.equal((await repo.findOrder({orderId:'order-1'}))?.subtotal,49.99);
  assert.equal((await repo.retrieveStripeSession('cs_test')).paymentIntentId,'pi_test');
  row={...orderRow,status:3};await assert.rejects(repo.findOrder({orderId:'order-1'}));
  session={id:'cs_test',amount_total:-1};await assert.rejects(repo.retrieveStripeSession('cs_test'));
});

test('finalisation validates known snapshot fields while retaining extension data',async()=>{
  let row:unknown={...orderRow,items_snapshot:{items:[],custom_metadata:{retained:true}}};
  const repo=createSupabaseOrderFinalisationRepository({database:database(()=>row),inventory:{
    finalise:async()=>{throw Error('unexpected inventory mutation');},close:async()=>{throw Error('unexpected close');}}});
  assert.deepEqual((await repo.findOrderByStripeIdentifiers({stripeSessionId:'cs_test'}))?.itemsSnapshot.custom_metadata,{retained:true});
  row={...orderRow,items_snapshot:{items:[{sku:'malformed'}]}};
  await assert.rejects(repo.findOrderByStripeIdentifiers({stripeSessionId:'cs_test'}));
});

test('email retry validates attempts before claiming a send',async()=>{
  let row:unknown=null;
  const repo=createSupabaseOrderEmailRetryRepository({database:database(()=>row)});
  assert.equal(await repo.claimRetryableOrderConfirmation({orderId:'order-1'}),null);
  row={id:'email-1',dedupe_key:'order_confirmation:order-1',order_id:'order-1',attempt_count:'2'};
  await assert.rejects(repo.claimRetryableOrderConfirmation({orderId:'order-1'}));
  row={attempt_count:-1};await assert.rejects(repo.markRetryFailed({emailEventId:'email-1',retryable:true,errorSummary:'synthetic failure'}));
});

test('email service honours claims and sends only through the injected delivery',async()=>{
  let claim='already_sent',sends=0;
  const repo=createSupabaseOrderEmailService({database:database(()=>[{claim_status:claim,email_event_id:'email-1'}]),
    alertRecipient:'admin@example.invalid',delivery:{confirmation:async()=>{sends++;},alert:async()=>{sends++;}}});
  assert.equal(await repo.sendOrderConfirmation(order),'skipped');assert.equal(sends,0);
  claim='claimed';assert.equal(await repo.sendOrderConfirmation(order),'sent');assert.equal(sends,1);
  claim='unknown';await assert.rejects(repo.sendNewOrderAlert(order));assert.equal(sends,1);
});

test('product and bulb readers reject malformed rows and preserve eligible checkout queries',async()=>{
  let rows:unknown=[{id:'variant-1',product_id:'product-1',sku:'NBL5001',price:'49.99',stock:2,attributes:{},active:true,
    product_name:'Bulb',category_slug:'bulb'}];
  const db=database(url=>{assert.ok(url.pathname.endsWith('/checkout_eligible_product_variants'));return rows;});
  const products=makeProductReader({database:db,offers:async()=>[]}),bulbs=makeBulbReader({database:db});
  assert.equal((await products.getVariantsByIds(['variant-1']))[0]?.sku,'NBL5001');
  assert.equal((await bulbs.getBulbCheckoutVariantsBySkus(['NBL5001']))[0]?.stock,2);
  rows=[{id:4}];await assert.rejects(products.getVariantsByIds(['variant-1']));
  await assert.rejects(bulbs.getBulbCheckoutVariantsBySkus(['NBL5001']));
});

test('wiper reader combines canonical pair identity with injected blade availability',async()=>{
  let stock=2;
  const reader=makeWiperReader({database:database(url=>{
    assert.equal(url.searchParams.get('driver_length_in'),'eq.26');
    assert.equal(url.searchParams.get('passenger_length_in'),'eq.18');
    return {id:'set-1',sku:'WPFP2618',slug:'front-pair',name:'Front pair',set_type:'front_pair',driver_length_in:26,
      passenger_length_in:18,rear_length_in:null,price:49.99,compare_at_price:null,active:true,
      visibility_status:'public',content_status:'approved',commerce_status:'active',checkout_enabled:true};
  }),inventory:{availability:async skus=>{assert.deepEqual(skus,['WPFP1826']);return {WPFP1826:stock};}}});
  assert.equal((await reader.getWiperSetByLengths(18,26))?.purchasable,true);
  stock=0;assert.equal((await reader.getWiperSetBySku('WPFP2618'))?.purchasable,false);
  assert.equal(await reader.getWiperSetByLengths(7,26),null);
});

test('checkout rejects unrelated identities and duplicate fitment responses before trusting the cart',async()=>{
  const item:CartItem={productId:'product-1',variantId:'variant-1',sku:'client',name:'client',category:'client',qty:1,price:1,attributes:{}};
  const deps:CheckoutCatalogue={allowTestProduct:false,products:{getVariantsByIds:async()=>[
    {id:'variant-1',product_id:'other-product',sku:'AUTH',product_name:'Authoritative',category_slug:'bulb',price:19.99,stock:2,attributes:{},active:true}]},
    bulbs:{getBulbCheckoutVariantsBySkus:async()=>[]},wipers:{getWiperSetsByIds:async()=>[],getWiperRearAddonsByIds:async()=>[]},commercial:async()=>new Map()};
  let rows:unknown=[];
  const repo=createSupabaseCheckoutProductRepository({...deps,database:database(()=>rows)});
  await assert.rejects(repo.loadTrustedCartItems([item]),/no longer available/);
  const canonical='ap_00000000000000000001';
  rows=[{application_id:canonical},{application_id:canonical}];
  await assert.rejects(repo.loadTrustedCartItems([{...item,attributes:{vehicle_fitment_application_id:canonical}}]));
  await assert.rejects(repo.loadTrustedCartItems([{...item,productId:'test_product'}]),/disabled/);
});
