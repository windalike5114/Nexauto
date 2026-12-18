import test from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';
import {createClient} from '@supabase/supabase-js';
import {makeWiperReader} from '@/src/infrastructure/storefront-read';
import {wiperCartLines} from '@/src/domain/cart';
import {blackFriday,campaignState,campaignPrice,welcomeRegistrationAllowed} from '@/src/domain/campaign';
import {computeOrderPricing,calculateCartPricing,calculateOrderTotals,currentCartItem,cartLineAmounts,getWiperPairLineTotal,getWiperBundleSavings,type PricingInputItem} from '@/lib/domain/pricing';
import {createStripeCheckoutSessionAdapter,buildStripeSessionParams} from '@/lib/infrastructure/stripe/create-checkout-session';
import type {StripeCheckoutSessionAdapterInput} from '@/lib/domain/checkout';
import {trustedFrontPair, trustedRearBlade, trustedVariant} from '@/lib/domain/checkout/trusted-lines';
import type {WiperSet,WiperRearAddon} from '@/src/domain/storefront';
import {readAccountSnapshot} from '@/src/application/account';
import {prepareCheckout} from '@/lib/application/checkout/create-checkout-session';
import type {CheckoutServiceDependencies} from '@/lib/domain/checkout';
import {buildCheckoutDraft} from '@/src/infrastructure/checkout';

const active=Date.parse('2026-11-10T00:00:00Z');
function line(sku:string,category:string,unit:number,reference?:number,quantity=1):PricingInputItem {
  return {productId:sku.startsWith('WPFP')?'wiper_set':'product-'+sku,variantId:sku,sku,name:sku,category,quantity,
    unitAmountMinor:unit,referenceUnitAmountMinor:reference,bundleEligible:sku.startsWith('WPFP'),bundleCategory:'front-wiper-pair',attributes:{}};
}
function price(items:PricingInputItem[],welcome=false) {
  return computeOrderPricing({currency:'nzd',items,customer:{welcomeRewardEligible:welcome},shipping:{country:'NZ',promotionalFreeShipping:true,standardShippingMinor:800}});
}
test('New Zealand campaign and phase boundaries include 9–29 November, with 28–29 as the second phase',()=>{
  assert.equal(campaignState(blackFriday.start-1).active,false);
  assert.equal(campaignState(blackFriday.start).phase,'early-bird');
  assert.equal(campaignState(blackFriday.phaseEnd).dates,'28–29 November 2026');
  assert.equal(campaignState(blackFriday.end-1).active,true);
  assert.equal(campaignState(blackFriday.end).active,false);
});
test('front wipers use the reference price, presentation is idempotent, and the normal price returns after the campaign',()=>{
  const normal={price:59.99,compareAtPrice:89,sku:'WPFP1824'};
  const sale=campaignPrice(normal,active);
  assert.equal(sale.price,53.4);
  assert.equal(campaignPrice({...normal,...sale},active).price,53.4);
  assert.equal(campaignPrice({...normal,...sale},blackFriday.end).price,59.99);
  assert.equal(campaignPrice({price:19.99,sku:'WPR15'},active).price,17.99);
  assert.equal(campaignPrice({price:10,category:'bulb'},active).price,10);
  assert.equal(campaignPrice({price:10.01,category:'filter'},active).price,8.51);
  assert.equal(campaignPrice({price:59.99,sku:'WPFP1824'},active).price,53.4);
});
test('registrations during the campaign receive no welcome coupon, while old and subsequent registrations retain eligibility',()=>{
  assert.equal(welcomeRegistrationAllowed(new Date(blackFriday.start-1).toISOString()),true);
  assert.equal(welcomeRegistrationAllowed(new Date(blackFriday.start).toISOString()),false);
  assert.equal(welcomeRegistrationAllowed(new Date(blackFriday.end-1).toISOString()),false);
  assert.equal(welcomeRegistrationAllowed(new Date(blackFriday.end).toISOString()),true);
  assert.equal(welcomeRegistrationAllowed('invalid'),false);
});
test('mixed cart retains reference subtotals, exact category savings, zero rural shipping, and no bundle or welcome stacking',t=>{
  t.mock.method(Date,'now',()=>active);
  const items=[line('WPFP1824','wiper',5340,8900,2),line('NOF1000','filter',8500,10000),line('NBP1000','brake-pad',9000,10000),line('WPR15','wiper',1799,1999),line('NBL1000','bulb',1000)];
  const result=price(items,true).result;
  assert.equal(result.productSubtotalMinor,40799);
  assert.equal(result.discountTotalMinor,9820);
  assert.equal(result.grandTotalMinor,30979);
  assert.equal(result.shippingMinor,0);
  assert.equal(result.bundleDiscountMinor,0);
  assert.equal(result.welcomeRewardMinor,0);
  assert.equal(result.discounts[0]?.label,'Discount');
  assert.equal(result.lines.reduce((sum,item)=>sum+item.discountMinor,0),9820);
});

function rearBlade():WiperRearAddon {
  return {id:'rear',slug:'rear-15',name:'Rear blade',rearLengthIn:15,price:19.99,active:true,inventoryQuantity:999};
}

test('rear catalogue prices survive front-plus-rear cart construction without repeated discounts',async t=>{
  t.mock.method(Date,'now',()=>active);
  const row={id:'rear',slug:'rear-15',name:'Rear blade',rear_length_in:15,price:19.99,active:true};
  const database=createClient('http://127.0.0.1:54321','synthetic',{auth:{persistSession:false},global:{fetch:async(input,init)=>{
    const request=new Request(input,init);
    return Response.json(request.headers.get('accept')?.includes('vnd.pgrst.object')?row:[row]);
  }}});
  const reader=makeWiperReader({database:()=>database,inventory:{availability:async()=>({WPR15:999})}});
  const rear=await reader.getWiperRearAddonByLength(15);assert.ok(rear);
  assert.equal(rear.price,17.99);assert.equal(rear.compareAtPrice,19.99);
  assert.deepEqual(await reader.getWiperRearAddonById('rear'),rear);
  assert.deepEqual(await reader.getWiperRearAddonsByIds(['rear']),[rear]);
  const vehicle={makeId:'make',modelId:'model',make:'Toyota',model:'Corolla',year:'2018'};
  const pair:WiperSet={id:'pair',sku:'WPFP1824',slug:'pair',name:'Front pair',setType:'front_pair',driverLengthIn:24,passengerLengthIn:18,rearLengthIn:null,
    price:53.4,regularPrice:59.99,compareAtPrice:89,active:true,commerceStatus:'active',checkoutEnabled:true,purchasable:true,inventoryQuantity:999};
  const items=wiperCartLines({pair,rear,includeRear:true,vehicle,checkedVehicle:vehicle,status:'fits',imageUrl:'/test.png'});
  assert.equal(items.length,2);assert.equal(items[1]?.regularPrice,19.99);
  const total=calculateOrderTotals(calculateCartPricing(items));
  assert.equal(total.subtotal,108.99);assert.equal(total.discount,37.6);assert.equal(total.grandTotal,71.39);
  t.mock.method(Date,'now',()=>blackFriday.end);
  assert.equal((await reader.getWiperRearAddonByLength(15))?.price,19.99);
});

test('rear-only checkout keeps the old welcome coupon unused and submits one generic Stripe discount',async t=>{
  t.mock.method(Date,'now',()=>active);
  const initial=payment(),rear=rearBlade();
  const item=trustedRearBlade({productId:'wiper_rear_addon',variantId:rear.id,sku:'WPR15',name:rear.name,category:'wiper',qty:2,price:0.01,attributes:{}},rear);
  const command={checkoutRequestId:'rear-request',items:[item],customer:{email:'buyer@example.invalid',userId:'old-user',registeredAt:'2026-10-01T00:00:00Z'},welcomeRewardApplied:true,shippingAddress:initial.shippingAddress,siteUrl:'https://example.test'};
  const fail=async()=>{throw Error('Unexpected persistence or payment');};
  const deps:CheckoutServiceDependencies={products:{loadTrustedCartItems:async items=>items},customers:{hasExistingOrders:async()=>false},coupons:{resolveCoupon:async()=>null},
    orders:{createPendingOrder:fail,attachStripeSession:async()=>{},markCheckoutSessionFailed:async()=>{}},payments:{createCheckoutSession:fail},logger:{info(){},error(){}}};
  const prepared=await prepareCheckout(command,deps);assert.equal(prepared.ok,true);if(!prepared.ok)return;
  const quote=prepared.value.paymentInput;
  assert.equal(quote.pricing.productSubtotalMinor,3998);assert.equal(quote.pricing.discountTotalMinor,400);assert.equal(quote.pricing.grandTotalMinor,3598);
  assert.equal(quote.pricing.welcomeRewardMinor,0);assert.equal(prepared.value.pendingOrderInput.rewardState.applied,false);
  const rows=JSON.parse(buildCheckoutDraft(prepared.value.pendingOrderInput,quote).itemsJson);
  assert.equal(rows[0].line_subtotal,39.98);assert.equal(rows[0].line_discount,4);assert.equal(rows[0].line_total,35.98);
  const requests:URLSearchParams[]=[];
  const transport:typeof fetch=async(input,init)=>{
    const request=new Request(input,init);requests.push(new URLSearchParams(await request.text()));
    return Response.json(request.url.endsWith('/v1/coupons')?{id:'coupon_rear',object:'coupon'}:{id:'cs_test_rear',url:'https://checkout.stripe.com/c/pay/cs_test_rear'});
  };
  const stripe=new Stripe('sk_test_synthetic',{httpClient:Stripe.createFetchHttpClient(transport),maxNetworkRetries:0});
  t.mock.method(Date,'now',()=>blackFriday.end);
  await createStripeCheckoutSessionAdapter(stripe).createCheckoutSession({...quote,customerEmail:null,orderId:initial.orderId,orderNumber:'NX-REAR'});
  assert.equal(requests[0]?.get('amount_off'),'400');assert.equal(requests[0]?.get('name'),'Discount');
  assert.equal(requests[1]?.get('line_items[0][price_data][unit_amount]'),'1999');assert.equal(requests[1]?.get('line_items[0][quantity]'),'2');
  assert.equal(requests[1]?.get('discounts[0][coupon]'),'coupon_rear');
});

test('rear prices reject client amounts, remain idempotent and restore at campaign end',t=>{
  t.mock.method(Date,'now',()=>active);
  const item={productId:'wiper_rear_addon',variantId:'rear',sku:'WPR15',name:'Rear blade',category:'wiper',qty:3,price:0.01,compareAtPrice:1000,regularPrice:0.01,attributes:{}};
  const rear=rearBlade();
  const trusted=trustedRearBlade(item,rear);
  assert.equal(trusted.price,17.99);assert.equal(trusted.compareAtPrice,19.99);assert.equal(trusted.regularPrice,19.99);
  const displayed={...rear,...campaignPrice({...rear,sku:'WPR15'},active)};
  assert.deepEqual(trustedRearBlade(item,displayed),trusted);
  assert.equal(currentCartItem(currentCartItem(trusted)).price,17.99);
  assert.deepEqual(cartLineAmounts(trusted),{reference:59.97,total:53.97});
  const total=calculateOrderTotals(calculateCartPricing([trusted]));
  assert.equal(total.subtotal,59.97);assert.equal(total.discount,6);assert.equal(total.grandTotal,53.97);
  assert.throws(()=>trustedRearBlade(item,{...rear,inventoryQuantity:2}),/unavailable/);
  t.mock.method(Date,'now',()=>blackFriday.end);
  assert.equal(trustedRearBlade(item,displayed).price,19.99);
  assert.equal(currentCartItem(trusted).price,19.99);
  assert.equal(cartLineAmounts(trusted).reference,undefined);
});
test('cart summary and stale cart lines resolve to the same payable price and restore the prior regular price',t=>{
  t.mock.method(Date,'now',()=>active);
  const item={productId:'wiper_set',variantId:'pair',sku:'WPFP1824',name:'Front set',category:'wiper',qty:2,price:59.99,compareAtPrice:89,bundleEligible:true,bundleCategory:'front-wiper-pair',attributes:{}};
  const current=currentCartItem(item);
  const totals=calculateOrderTotals(calculateCartPricing([current]));
  assert.equal(totals.subtotal,178);
  assert.equal(totals.discount,71.2);
  assert.equal(totals.grandTotal,106.8);
  assert.equal(getWiperPairLineTotal(2),106.8);
  assert.equal(getWiperBundleSavings(2),0);
  assert.deepEqual(cartLineAmounts(current),{reference:178,total:106.8});
  t.mock.method(Date,'now',()=>blackFriday.end);
  assert.equal(currentCartItem(current).price,59.99);
  assert.equal(cartLineAmounts(current).reference,undefined);
  assert.equal(calculateOrderTotals(calculateCartPricing([current])).grandTotal,109.99);
});
test('authoritative product resolution discards forged client prices, reference prices and discount metadata',t=>{
  t.mock.method(Date,'now',()=>active);
  const original=payment().items[0];assert.ok(original);
  const forged={...original.cartItem,price:0.01,compareAtPrice:1000,regularPrice:0.01};
  const set:WiperSet={id:'pair',sku:'WPFP1824',slug:'pair',name:'Real pair',setType:'front_pair',driverLengthIn:24,passengerLengthIn:18,rearLengthIn:null,
    price:59.99,compareAtPrice:89,active:true,visibilityStatus:'public',contentStatus:'approved',commerceStatus:'active',checkoutEnabled:true,purchasable:true,inventoryQuantity:999};
  const wiper=trustedFrontPair(forged,set);
  assert.equal(wiper.price,53.4);assert.equal(wiper.compareAtPrice,89);assert.equal(wiper.regularPrice,59.99);
  const filter=trustedVariant({...forged,productId:'real-product'},{id:'real-variant',product_id:'real-product',sku:'NOF1000',product_name:'Real filter',category_slug:'filter',price:20,stock:999,active:true,attributes:{}});
  assert.equal(filter.price,17);assert.equal(filter.compareAtPrice,20);assert.equal(filter.regularPrice,20);
  t.mock.method(Date,'now',()=>blackFriday.end);
  assert.equal(trustedFrontPair(forged,set).price,59.99);
  assert.equal(trustedVariant({...forged,productId:'real-product'},{id:'real-variant',product_id:'real-product',sku:'NOF1000',product_name:'Real filter',category_slug:'filter',price:20,stock:999,active:true,attributes:{}}).price,20);
});
test('server checkout blocks old welcome coupon stacking and refuses issuing a coupon to campaign registrations',async t=>{
  t.mock.method(Date,'now',()=>active);
  const paymentInput=payment();
  const original=paymentInput.items[0];assert.ok(original);
  const command={checkoutRequestId:'synthetic-request',items:[original.cartItem],customer:{email:'buyer@example.invalid',userId:'old-user',registeredAt:'2026-10-01T00:00:00Z'},welcomeRewardApplied:true,shippingAddress:paymentInput.shippingAddress,siteUrl:'https://example.test'};
  const deps:CheckoutServiceDependencies={products:{loadTrustedCartItems:async items=>items},customers:{hasExistingOrders:async()=>false},coupons:{resolveCoupon:async()=>null},
    orders:{createPendingOrder:async()=>{throw Error('No order should be persisted');},attachStripeSession:async()=>{},markCheckoutSessionFailed:async()=>{}},
    payments:{createCheckoutSession:async()=>{throw Error('No provider call allowed');}},logger:{info(){},error(){}}};
  const old=await prepareCheckout(command,deps);assert.equal(old.ok,true);
  if(old.ok){assert.equal(old.value.paymentInput.pricing.welcomeRewardMinor,0);assert.equal(old.value.paymentInput.pricing.grandTotalMinor,5340);assert.equal(old.value.pendingOrderInput.rewardState.applied,false);}
  const manual=await prepareCheckout({...command,couponCode:'OTHER10'},{...deps,coupons:{resolveCoupon:async()=>({code:'OTHER10',label:'Other code',amountOffMinor:1000})}});
  assert.equal(manual.ok,true);
  if(manual.ok){
    assert.equal(manual.value.paymentInput.pricing.grandTotalMinor,4340);
    const rows=JSON.parse(buildCheckoutDraft(manual.value.pendingOrderInput,manual.value.paymentInput).itemsJson);
    assert.equal(rows[0].line_subtotal,89);assert.equal(rows[0].line_discount,45.6);assert.equal(rows[0].line_total,43.4);
    assert.equal(manual.value.pendingOrderInput.rewardState.applied,false);
  }
  const bulb={...original.cartItem,productId:'bulb',variantId:'bulb',sku:'NBL1000',category:'bulb',price:20,compareAtPrice:undefined,regularPrice:undefined};
  const newAccount=await prepareCheckout({...command,items:[bulb],customer:{...command.customer,registeredAt:'2026-11-09T00:00:00Z'}},deps);
  assert.equal(newAccount.ok,true);if(newAccount.ok)assert.equal(newAccount.value.paymentInput.pricing.welcomeRewardMinor,0);
  const oldBulb=await prepareCheckout({...command,items:[bulb]},deps);
  assert.equal(oldBulb.ok,true);if(oldBulb.ok){assert.equal(oldBulb.value.paymentInput.pricing.welcomeRewardMinor,200);assert.equal(oldBulb.value.paymentInput.pricing.grandTotalMinor,1800);}
});
test('campaign signup never displays an issued coupon, including after an ordinary paid purchase',async()=>{
  const user={id:'user',email:'buyer@example.invalid',emailVerified:true,name:null,registeredAt:'2026-11-10T00:00:00Z'};
  const result=await readAccountSnapshot({user,profile:{id:'profile',authUserId:user.id,email:user.email,name:null},context:{authUserId:user.id,customerProfileId:'profile'}},
    {vehicles:async()=>[],orders:async()=>[],welcomeUsed:async()=>true},
    {claimVerifiedEmailOrders:async()=>({claimedCount:0,alreadyOwnedCount:0,conflictCount:0,skippedCount:0,claimedOrderIds:[]})});
  assert.equal(result.ok,true);if(result.ok)assert.equal(result.value.welcomeReward.status,'unavailable');
});
function payment():StripeCheckoutSessionAdapterInput {
  const item={productId:'wiper_set',variantId:'pair',sku:'WPFP1824',name:'Front wiper set',category:'wiper',qty:1,price:53.4,compareAtPrice:89,regularPrice:59.99,attributes:{}};
  return {checkoutRequestId:'request-bf-fixture',orderId:'11111111-1111-4111-8111-111111111111',orderNumber:'NX-TEST',siteUrl:'https://example.test',customerEmail:null,
    pricingVersion:'2026-11-non-gst-v3',shippingAddress:{recipientName:'Test Customer',phone:'0210000000',line1:'1 Test Road',line2:'',suburb:'Rural',city:'Auckland',region:'Auckland',postcode:'0799',country:'NZ',source:'manual',formatted:'1 Test Road'},
    items:[{cartItem:item,id:item.variantId,productId:item.productId,sku:item.sku,name:item.name,price:89,checkoutQuantity:1,checkoutLineTotal:53.4,campaignDiscount:35.6,attributes:{black_friday_discount:999}}],vehicle:null,
    pricing:price([line('WPFP1824','wiper',5340,8900)]).result,couponCode:null};
}
test('Stripe shows the reference subtotal and a separate exact discount, using an idempotent single-use coupon',async t=>{
  t.mock.method(Date,'now',()=>active);
  const requests:Array<{url:string;body:URLSearchParams;idempotency:string|null}>=[];
  const transport:typeof fetch=async(input,init)=>{
    const request=new Request(input,init);
    requests.push({url:request.url,body:new URLSearchParams(await request.text()),idempotency:request.headers.get('idempotency-key')});
    const body=request.url.endsWith('/v1/coupons')?{id:'coupon_bf_fixture',object:'coupon'}:{id:'cs_test_bf',url:'https://checkout.stripe.com/c/pay/cs_test_bf'};
    return new Response(JSON.stringify(body),{status:200,headers:{'content-type':'application/json'}});
  };
  const stripe=new Stripe('sk_test_synthetic',{httpClient:Stripe.createFetchHttpClient(transport),maxNetworkRetries:0});
  const result=await createStripeCheckoutSessionAdapter(stripe).createCheckoutSession(payment());
  assert.equal(result.sessionId,'cs_test_bf');
  assert.equal(requests.length,2);
  assert.equal(requests[0]?.body.get('amount_off'),'3560');
  assert.equal(requests[0]?.body.get('name'),'Discount');
  assert.equal(requests[0]?.body.get('max_redemptions'),'1');
  assert.equal(requests[0]?.idempotency,'campaign-discount:11111111-1111-4111-8111-111111111111');
  assert.equal(requests[1]?.body.get('line_items[0][price_data][unit_amount]'),'8900');
  assert.equal(requests[1]?.body.get('discounts[0][coupon]'),'coupon_bf_fixture');
  assert.match(requests[1]?.body.get('line_items[0][price_data][product_data][description]')??'',/Saving: NZ\$35\.60/);
  assert.doesNotMatch(requests[1]?.body.get('line_items[0][price_data][product_data][description]')??'',/Black Friday/);
  assert.doesNotMatch(requests[1]?.body.get('line_items[0][price_data][product_data][description]')??'',/999/);
  assert.equal(requests[1]?.idempotency,'11111111-1111-4111-8111-111111111111');
});
test('a campaign Checkout cannot accidentally submit gross prices without its separate Stripe discount',t=>{
  t.mock.method(Date,'now',()=>active);
  assert.throws(()=>buildStripeSessionParams(payment()),/discount is missing/);
});
