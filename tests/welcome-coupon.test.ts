import test from 'node:test';
import { mockRegularTradingDate } from './helpers/regular-trading-date';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {z} from 'zod';
import {welcomeCouponDiscountMinor,computeOrderPricing,calculateCartPricing,calculateOrderTotals} from '../lib/domain/pricing';
import {buildRewardState} from '../lib/domain/checkout';
import {readAccountSnapshot} from '../src/application/account';
import {makeGuestAccountRepository} from '../src/infrastructure/account';
import {makeCheckoutPost,CheckoutRequestFailure,makeFrozenPaymentParser} from '../src/interface/checkout';
import {checkoutError} from '../src/domain/checkout';
import {PricingVersionSchema} from '../src/interface/commerce-validation';
import type {AccountOwner,AccountOrderData,CustomerOrderClaimRepository} from '../src/domain/account';
import type {PricingInputItem} from '../lib/domain/pricing';

const owner:AccountOwner={user:{id:'user',email:'buyer@example.invalid',emailVerified:true,name:null},
  profile:{id:'profile',authUserId:'user',email:'buyer@example.invalid',name:null},context:{authUserId:'user',customerProfileId:'profile'}};
const claims:CustomerOrderClaimRepository={claimVerifiedEmailOrders:async()=>({claimedCount:0,alreadyOwnedCount:0,conflictCount:0,skippedCount:0,claimedOrderIds:[]})};
const item:PricingInputItem={productId:'filter',variantId:'filter',sku:'FILTER',name:'Filter',category:'filter',quantity:1,unitAmountMinor:5999,bundleEligible:false,attributes:{}};

mockRegularTradingDate();

test('one-time welcome coupon scales with merchandise value and rounds to cents',()=>{
  for(const [subtotal,discount] of [[0,0],[1,0],[5,1],[100,10],[5999,600],[20000,2000],[-100,0]]){
    assert.equal(welcomeCouponDiscountMinor(subtotal??0),discount);
  }
});

test('welcome coupon and shipping preserve totals without GST in the cart preview',()=>{
  const pricing=computeOrderPricing({currency:'nzd',items:[item],customer:{welcomeRewardEligible:true},
    coupon:{code:'EXTRA20',percentOff:20,label:'20% off'},shipping:{country:'NZ',promotionalFreeShipping:false,standardShippingMinor:800}});
  assert.equal(pricing.result.welcomeRewardMinor,600);
  assert.equal(pricing.result.couponDiscountMinor,1080);
  assert.equal(pricing.result.grandTotalMinor,5119);
  assert.equal(pricing.result.gstIncludedMinor,0);
  assert.equal(pricing.result.taxIncludedMinor,0);
  assert.equal(pricing.lines.reduce((sum,line)=>sum+line.totalMinor,0)+800,5119);
  const cart=calculateCartPricing([{productId:'filter',variantId:'filter',sku:'FILTER',name:'Filter',category:'filter',qty:1,price:59.99,attributes:{}}]);
  const totals=calculateOrderTotals(cart,(600+1080)/100);
  assert.equal(totals.grandTotal,(pricing.result.grandTotalMinor-800)/100);
  assert.equal(totals.gstIncluded,0);
  assert.equal(pricing.result.discounts.find(discount=>discount.type==='welcome_reward')?.label,'10% off welcome coupon');
});

test('welcome coupon state caps the recorded amount at the actual percentage and requires authentication',()=>{
  const input={requested:true,hasCustomerEmail:true,eligible:true,appliedAmountMinor:99999,subtotalAfterBundleMinor:20000};
  assert.equal(buildRewardState(input).amountMinor,2000);
  assert.equal(buildRewardState({...input,appliedAmountMinor:1800}).amountMinor,1800);
  for(const [change,reason] of [
    [{requested:false},'not_requested'],[{hasCustomerEmail:false},'not_authenticated'],[{eligible:false},'already_used'],
    [{subtotalAfterBundleMinor:0},'minimum_not_met'],[{appliedAmountMinor:0},'minimum_not_met'],
  ] satisfies [Partial<typeof input>,string][]){
    assert.equal(buildRewardState({...input,...change}).reason,reason);
  }
});

test('percentage discount allocation never overdraws remaining cents across many small lines',()=>{
  const items=Array.from({length:22},(_,index)=>({...item,lineId:`line-${index}`,unitAmountMinor:5}));
  const pricing=computeOrderPricing({currency:'nzd',items,customer:{welcomeRewardEligible:true},
    shipping:{country:'NZ',promotionalFreeShipping:true,standardShippingMinor:800}});
  assert.equal(pricing.result.welcomeRewardMinor,11);
  assert.equal(pricing.result.grandTotalMinor,99);
  assert.equal(pricing.lines.reduce((sum,line)=>sum+line.welcomeRewardMinor,0),11);
  assert.equal(pricing.lines.reduce((sum,line)=>sum+line.totalMinor,0),99);
  for(const line of pricing.lines){assert.ok(line.welcomeRewardMinor>=0);assert.ok(line.totalMinor<=5);}
});

test('account exposes a percentage coupon and only completed purchases consume first-order eligibility',async()=>{
  for(const status of ['paid','refunded','pending','failed','cancelled','none']){
    const orders:AccountOrderData[]=status==='none'?[]:[{id:'order',orderNumber:null,createdAt:'2026-11-05',paymentStatus:status,
      fulfillmentStatus:null,vehicle:null,items:[],total:10,ownershipSource:'profile'}];
    const result=await readAccountSnapshot(owner,{vehicles:async()=>[],orders:async()=>orders,welcomeUsed:async()=>['paid','refunded'].includes(status)},claims);
    assert.equal(result.ok,true);
    if(result.ok)assert.deepEqual(result.value.welcomeReward,{percentOff:10,status:['paid','refunded'].includes(status)?'used':'available'});
  }
});

test('checkout eligibility lookup normalizes the verified email and includes paid/refunded orders only',async()=>{
  let request:URL|null=null;
  const client=createClient('http://127.0.0.1:54321','synthetic',{auth:{persistSession:false,autoRefreshToken:false},
    global:{fetch:async input=>{request=new URL(String(input));return Response.json([]);}}});
  assert.equal(await makeGuestAccountRepository(()=>client).hasOrders(' Buyer@Example.Invalid '),false);
  assert.ok(request);
  assert.equal(request.searchParams.get('email'),'eq.buyer@example.invalid');
  assert.equal(request.searchParams.get('status'),'in.(paid,refunded)');
});

test('duplicate coupon checkout produces an actionable conflict without leaking storage details',async()=>{
  assert.deepEqual(checkoutError(new Error('WELCOME_COUPON_UNAVAILABLE')),{code:'WELCOME_COUPON_UNAVAILABLE'});
  const handler=makeCheckoutPost({parse:()=>({}),start:async()=>{throw new CheckoutRequestFailure('WELCOME_COUPON_UNAVAILABLE',null);}});
  const response=await handler(new Request('https://shop.test/api/checkout',{method:'POST',
    headers:{'Content-Type':'application/json','x-checkout-request-id':'test-coupon'},body:'{}'}));
  assert.equal(response.status,409);
  assert.match((await response.json()).error,/used or reserved in another checkout/);
});

test('historical fixed-value pricing remains readable alongside the new percentage version',()=>{
  assert.equal(PricingVersionSchema.parse('2026-11-non-gst-v3'),'2026-11-non-gst-v3');
  assert.equal(PricingVersionSchema.parse('2026-07-v1'),'2026-07-v1');
  assert.equal(PricingVersionSchema.parse('2026-11-welcome-percent-v2'),'2026-11-welcome-percent-v2');
});

test('resuming a frozen checkout preserves its original pricing version and discount amount',()=>{
  const parse=makeFrozenPaymentParser({cart:z.object({}),pricing:z.object({welcomeRewardMinor:z.number()}),shipping:z.object({})});
  const frozen={checkoutRequestId:'original',siteUrl:'https://shop.test',customerEmail:'buyer@example.invalid',shippingAddress:{},
    items:[{cartItem:{},id:'filter',productId:'filter',sku:'FILTER',name:'Filter',price:20,attributes:{}}],
    vehicle:null,pricing:{welcomeRewardMinor:1000},couponCode:null};
  const old=parse(JSON.stringify(frozen));
  assert.equal(old.pricingVersion,'2026-07-v1');assert.equal(old.pricing.welcomeRewardMinor,1000);
  const current=parse(JSON.stringify({...frozen,pricingVersion:'2026-11-welcome-percent-v2',pricing:{welcomeRewardMinor:200}}));
  assert.equal(current.pricingVersion,'2026-11-welcome-percent-v2');assert.equal(current.pricing.welcomeRewardMinor,200);
  assert.throws(()=>parse(JSON.stringify({...frozen,pricingVersion:'unknown'})));
});
