import test,{mock} from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';
import {checkoutShippingAddress,MAX_DELIVERY_NOTES_LENGTH,canonicalCheckout} from '../src/domain/checkout';
import {validateCheckoutRequest,CheckoutShippingAddressSchema} from '../src/interface/commerce-validation';
import {validateCheckoutDetails} from '../src/interface/checkout';
import {buildCheckoutDraft} from '../src/infrastructure/checkout';
import {computeOrderPricing} from '../lib/domain/pricing';
import {buildPreparedCheckout,type CreateCheckoutCommand,type StripeCheckoutSessionAdapterInput} from '../lib/domain/checkout';
import {createStripeCheckoutSessionAdapter} from '../lib/infrastructure/stripe/create-checkout-session';
import {makeFrozenPaymentParser} from '../src/interface/checkout';
import {LegacyCartItemSchema,PricingResultSchema} from '../src/interface/commerce-validation';
import {orderConfirmationMessage,newOrderAlertMessage} from '../src/interface/email';
import {z} from 'zod';
import {createSupabaseOrderFinalisationRepository} from '../lib/infrastructure/supabase';
import type {FinalisableOrder} from '../lib/domain/orders';

const billing={recipientName:'Billing Buyer',phone:'0210000001',line1:'1 Example Road',city:'Auckland',postcode:'1010',country:'NZ'} satisfies StripeCheckoutSessionAdapterInput['shippingAddress'];
const shipping={...billing,recipientName:'Shipping Recipient',line1:'2 Example Lane',city:'Wellington',postcode:'6011'};
const item={productId:'fixture-product',variantId:'fixture-variant',sku:'FIXTURE',name:'Fixture item',category:'bulb',qty:1,price:20,bundleEligible:false,attributes:{}};
const pricing=computeOrderPricing({currency:'nzd',items:[{productId:item.productId,variantId:item.variantId,sku:item.sku,name:item.name,quantity:1,unitAmountMinor:2000,bundleEligible:false,attributes:{}}],customer:{welcomeRewardEligible:false},shipping:{country:'NZ',promotionalFreeShipping:true,standardShippingMinor:0}});
const command:CreateCheckoutCommand={checkoutRequestId:'address-fixture',items:[item],billingAddress:billing,shippingAddress:shipping,welcomeRewardApplied:false,customer:{email:'fixture@example.invalid'},siteUrl:'https://example.invalid'};

test('default shipping follows the latest billing address and never submits a hidden shipping draft',()=>{
  assert.deepEqual(checkoutShippingAddress(billing,shipping,false,''),{...billing,deliveryNotes:undefined});
  assert.equal(checkoutShippingAddress({...billing,line1:'Updated billing road'},shipping,false,'').line1,'Updated billing road');
  assert.deepEqual(checkoutShippingAddress(billing,shipping,true,'  Leave at reception  '),{...shipping,deliveryNotes:'Leave at reception'});
  assert.equal(checkoutShippingAddress(billing,shipping,false,'Leave at reception').line1,billing.line1);
  assert.equal(billing.line1,'1 Example Road');assert.equal(shipping.line1,'2 Example Lane');
});

test('both addresses are independently validated; notes are optional, trimmed and bounded server side',()=>{
  const payload={items:[item],customer:{email:'fixture@example.invalid'},billingAddress:billing,shippingAddress:{...shipping,deliveryNotes:'  Leave at reception  '}};
  const result=validateCheckoutRequest(payload);assert.ok(result.ok);
  assert.equal(result.data.billingAddress?.city,'Auckland');assert.equal(result.data.shippingAddress.city,'Wellington');
  assert.equal(result.data.shippingAddress.deliveryNotes,'Leave at reception');
  assert.equal(validateCheckoutRequest({...payload,billingAddress:{...billing,postcode:'bad'}}).ok,false);
  assert.equal(validateCheckoutRequest({...payload,shippingAddress:{...shipping,deliveryNotes:'x'.repeat(MAX_DELIVERY_NOTES_LENGTH+1)}}).ok,false);
  assert.equal(validateCheckoutRequest({items:[item],shippingAddress:billing}).ok,true);
  assert.equal(CheckoutShippingAddressSchema.safeParse({...shipping,deliveryNotes:'x'.repeat(MAX_DELIVERY_NOTES_LENGTH)}).success,true);
  assert.equal(validateCheckoutDetails('fixture@example.invalid',shipping,{...billing,city:''}).success,false);
});

test('address and note changes participate in checkout identity, preparation, durable storage and frozen recovery',()=>{
  const next={...command,shippingAddress:{...shipping,deliveryNotes:'Leave at reception'}};
  assert.notEqual(canonicalCheckout(command),canonicalCheckout(next));
  assert.notEqual(canonicalCheckout(command),canonicalCheckout({...command,billingAddress:{...billing,line1:'Another road'}}));
  const prepared=buildPreparedCheckout(next,[item],pricing,undefined,false,new Map());
  const draft=buildCheckoutDraft(prepared.pendingOrderInput,prepared.paymentInput);
  const stored=z.object({shipping_address:CheckoutShippingAddressSchema,items_snapshot:z.object({billing_address:CheckoutShippingAddressSchema})}).parse(JSON.parse(draft.orderJson));
  assert.equal(stored.shipping_address.deliveryNotes,'Leave at reception');assert.equal(stored.items_snapshot.billing_address.line1,billing.line1);
  const parse=makeFrozenPaymentParser({cart:LegacyCartItemSchema,pricing:PricingResultSchema,shipping:CheckoutShippingAddressSchema});
  const payment=parse(draft.paymentJson);assert.equal(payment.billingAddress?.line1,billing.line1);assert.equal(payment.shippingAddress.line1,shipping.line1);
  const legacy=buildCheckoutDraft({...prepared.pendingOrderInput,billingAddress:undefined},prepared.paymentInput);
  const snapshot=z.object({items_snapshot:z.object({billing_address:CheckoutShippingAddressSchema})}).parse(JSON.parse(legacy.orderJson));
  assert.equal(snapshot.items_snapshot.billing_address.line1,shipping.line1);
});

test('Stripe customer billing and fulfilment shipping stay distinct without transmitting delivery notes as billing data',async()=>{
  const stripe=new Stripe('sk_test_local_fixture_only');
  const customers:Stripe.CustomerCreateParams[]=[];
  mock.method(stripe.customers,'create',async(params:Stripe.CustomerCreateParams)=>{customers.push(params);return {id:'cus_fixture'};});
  mock.method(stripe.checkout.sessions,'create',async(params:Stripe.Checkout.SessionCreateParams)=>{
    assert.equal(params.payment_intent_data?.shipping?.address?.line1,shipping.line1);
    return {id:'cs_fixture',url:'https://checkout.example.invalid/fixture'};
  });
  const prepared=buildPreparedCheckout(command,[item],pricing,undefined,false,new Map());
  const adapter=createStripeCheckoutSessionAdapter(stripe);
  await adapter.createCheckoutSession({...prepared.paymentInput,orderId:'fixture',orderNumber:null});
  assert.equal(customers[0]?.address?.line1,billing.line1);assert.equal(customers[0]?.name,billing.recipientName);
  assert.equal(customers[0]?.shipping?.address.line1,shipping.line1);assert.equal(customers[0]?.shipping?.name,shipping.recipientName);
  await adapter.createCheckoutSession({...prepared.paymentInput,billingAddress:undefined,orderId:'legacy-fixture',orderNumber:null});
  assert.equal(customers[1]?.address?.line1,shipping.line1);
});

test('fulfilment and confirmation email previews preserve and escape delivery notes without sending mail',()=>{
  const input={orderId:'fixture',orderNumber:'NEX00001',email:'fixture@example.invalid',customerEmail:'fixture@example.invalid',customerName:'Fixture',createdAt:'2026-11-09T00:00:00Z',currency:'nzd',subtotal:20,total:20,status:'paid',shippingAddress:{...shipping,deliveryNotes:'Gate <script>alert(1)</script> & bell'},billingAddress:billing,items:[],vehicle:null};
  const config={siteUrl:'https://example.invalid',logo:'https://example.invalid/logo.svg',support:'support@example.invalid',orders:'orders@example.invalid',orderSender:'orders@example.invalid',websiteSender:'website@example.invalid',noReplySender:'noreply@example.invalid'};
  for(const preview of [orderConfirmationMessage(input,config),newOrderAlertMessage(input,config)]){
    assert.match(preview.html,/Delivery notes/);assert.match(preview.html,/&lt;script&gt;/);assert.doesNotMatch(preview.html,/<script>/);
    assert.match(preview.text??'',/Delivery notes: Gate <script>/);assert.match(preview.html,/Shipping Recipient/);
  }
});

test('paid-order finalisation retains delivery instructions and billing fallback for storage and fulfilment',async()=>{
  const patches:Record<string,unknown>[]=[];
  const repo=createSupabaseOrderFinalisationRepository({database:()=>{throw Error('Unexpected database access');},inventory:{
    finalise:async input=>{patches.push(input.patch);return {order_number:'NEX00001',inventory_state:'committed'};},
    close:async()=>{throw Error('Unexpected close');},
  }});
  const order:FinalisableOrder={id:'fixture',email:'fixture@example.invalid',customerName:billing.recipientName,subtotal:20,currency:'nzd',status:'pending',stripeSessionId:'cs_fixture',stripePaymentIntentId:null,
    shippingAddress:{...shipping,deliveryNotes:'Leave at reception'},itemsSnapshot:{items:[],billing_address:billing}};
  const session={id:'cs_fixture',object:'checkout.session',payment_status:'paid',amount_total:2000,currency:'nzd'} satisfies Parameters<typeof repo.finalisePaidOrder>[0]['session'];
  const result=await repo.finalisePaidOrder({order,session,invoice:null,sourceLineKeys:[]});
  assert.deepEqual(result.shippingAddress,order.shippingAddress);assert.deepEqual(result.billingAddress,billing);
  assert.deepEqual(patches[0]?.shipping_address,order.shippingAddress);assert.deepEqual(patches[0]?.billing_address,billing);
  const providerBilling={line1:'Updated by payer',country:'NZ'};
  const updated=await repo.finalisePaidOrder({order,session:{...session,customer_details:{address:providerBilling}},invoice:null,sourceLineKeys:[]});
  assert.deepEqual(updated.billingAddress,providerBilling);assert.deepEqual(patches[1]?.billing_address,providerBilling);
});
