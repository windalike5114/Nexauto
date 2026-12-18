import test from 'node:test';
import assert from 'node:assert/strict';
import {christmas, christmasCoreBulbSkus, campaignState, campaignPrice, campaignPercent, isChristmasBulb, isChristmasFrontPair, welcomeCouponEnabled, welcomeRegistrationAllowed} from '@/src/domain/campaign';
import {readWelcomeReward,readAccountSnapshot} from '@/src/application/account';
import bulbCatalogue from '../data/bulbs/catalog.json';
import {quoteShipping, shippingZone} from '@/src/domain/shipping';
import {computeOrderPricing, calculateCartPricing, calculateCartLinePricing, calculateOrderTotals, currentCartItem, type PricingInputItem, type PricingInput} from '@/lib/domain/pricing';
import type {CartItem, WiperSet} from '@/src/domain/storefront';
import {prepareCheckout} from '@/lib/application/checkout/create-checkout-session';
import {trustedFrontPair, trustedLegacyBulb, trustedVariant} from '@/lib/domain/checkout/trusted-lines';
import type {CheckoutServiceDependencies} from '@/lib/domain/checkout';
import Stripe from 'stripe';
import {createStripeCheckoutSessionAdapter} from '@/lib/infrastructure/stripe/create-checkout-session';
import {makeSaveSavedDelivery} from '@/src/application/saved-checkout';
import type {SavedCheckout} from '@/src/domain/saved-checkout';
import type {CheckoutShippingAddress} from '@/lib/domain/checkout';
import {mapBulbDetail, bulbCartItem} from '@/src/domain/bulbs';

const auckland: CheckoutShippingAddress = {recipientName:'Sample Buyer',phone:'0210000000',line1:'1 Example Street',city:'Auckland',region:'Auckland',postcode:'1010',country:'NZ'};
const south = {...auckland,city:'Christchurch',region:'Canterbury',postcode:'8011'};
const north = {...auckland,city:'Wellington',region:'Wellington',postcode:'6011'};
const shipping: PricingInput['shipping'] = {country:'NZ',promotionalFreeShipping:false,standardShippingMinor:900,address:auckland};
function item(sku: string, unitAmountMinor: number, quantity = 1): PricingInputItem {
  const pair = isChristmasFrontPair({sku});
  return {productId:pair?'wiper_set':'bulb',variantId:sku,sku,name:sku,quantity,unitAmountMinor,
    bundleEligible:pair,bundleCategory:pair?'front-wiper-pair':undefined,attributes:{}};
}
function cartLine(sku: string, price: number, qty = 1): CartItem {
  const line = item(sku,Math.round(price*100),qty);
  return {productId:line.productId,variantId:sku,sku,name:sku,category:line.bundleEligible?'wiper':'bulb',qty,price,
    bundleEligible:line.bundleEligible,bundleCategory:line.bundleCategory,attributes:{}};
}
function price(items: PricingInputItem[], address = auckland, welcome = false, coupon = 0) {
  return computeOrderPricing({currency:'nzd',items,customer:{welcomeRewardEligible:welcome},shipping:{...shipping,address},
    coupon:coupon?{code:'SAMPLE',label:'Coupon',amountOffMinor:coupon}:undefined});
}

test('Christmas follows the stopped Black Friday event and ends at midnight on Christmas Day NZDT', () => {
  assert.equal(campaignState(Date.parse('2026-11-29T11:00:00Z')).active,false);
  assert.equal(campaignState(christmas.start-1).active,false);
  assert.equal(campaignState(christmas.start).id,christmas.id);
  assert.equal(campaignState(christmas.end-1).phase,'christmas');
  assert.equal(campaignState(christmas.end).active,false);
});
test('Christmas pauses welcome coupons and excludes campaign registrations consistently with Black Friday',async t=>{
  t.mock.method(Date,'now',()=>christmas.start);
  let eligibilityReads=0;
  const repository={user:async()=>({id:'old-user',email:'buyer@example.invalid',emailVerified:true,name:null,registeredAt:'2026-10-01T00:00:00Z'}),
    used:async()=>{eligibilityReads++;return false;}};
  assert.equal(welcomeCouponEnabled(),false);
  const paused=await readWelcomeReward(repository);
  assert.equal(paused.ok,true);
  if(paused.ok)assert.equal(paused.value.status,'unavailable');
  const user=await repository.user();
  const snapshot=await readAccountSnapshot({user,profile:{id:'profile',authUserId:user.id,email:user.email,name:null},context:{authUserId:user.id,customerProfileId:'profile'}},
    {vehicles:async()=>[],orders:async()=>[],welcomeUsed:repository.used},
    {claimVerifiedEmailOrders:async()=>({claimedCount:0,alreadyOwnedCount:0,conflictCount:0,skippedCount:0,claimedOrderIds:[]})});
  assert.equal(snapshot.ok,true);
  if(snapshot.ok)assert.equal(snapshot.value.welcomeReward.status,'unavailable');
  assert.equal(eligibilityReads,0);
  assert.equal(welcomeRegistrationAllowed(new Date(christmas.start-1).toISOString()),true);
  assert.equal(welcomeRegistrationAllowed(new Date(christmas.start).toISOString()),false);
  assert.equal(welcomeRegistrationAllowed(new Date(christmas.end-1).toISOString()),false);
  assert.equal(welcomeRegistrationAllowed(new Date(christmas.end).toISOString()),true);
  t.mock.method(Date,'now',()=>christmas.end);
  assert.equal(welcomeCouponEnabled(),true);
  const resumed=await readWelcomeReward(repository);
  if(resumed.ok)assert.equal(resumed.value.status,'available');
  assert.equal(eligibilityReads,1);
});
test('every bulb priced at least $20 qualifies, with user-approved common models in the smaller discount tier', t => {
  t.mock.method(Date,'now',()=>christmas.start);
  for (const row of bulbCatalogue) {
    const expected = row.priceNzd < 20 ? 0 : christmasCoreBulbSkus.includes(row.sku) ? 20 : 30;
    assert.equal(campaignPercent({sku:row.sku,price:row.priceNzd}),expected,row.sku);
  }
  assert.equal(campaignPercent({sku:'NXLB-H11-4P-LP',price:130,category:'bulb'}),20);
  assert.equal(campaignPercent({category:'bulbs',price:20}),30);
  assert.equal(campaignPercent({sku:'NBL5001',price:14,regularPrice:20}),20);
  for (const sku of ['WPFP0021','WPR15','NOF1700','NBP1200']) assert.equal(campaignPercent({sku,price:20}),0);
  assert.equal(isChristmasBulb(),false);
  assert.equal(isChristmasBulb({sku:'NBL5001'}),false);
  assert.equal(isChristmasBulb({sku:'NBL5001',price:19.99}),false);
  assert.equal(isChristmasBulb({category:'bulb',price:Infinity}),false);
  assert.equal(isChristmasFrontPair({}),false);
  assert.equal(isChristmasFrontPair({frontPair:true}),true);
});
test('catalogue prices are idempotent, respect lower ordinary prices and restore after Christmas', () => {
  const front = {sku:'WPFP1824',price:59.99,compareAtPrice:89};
  const sale = campaignPrice(front,christmas.start);
  assert.equal(sale.price,53.40);
  assert.equal(sale.compareAtPrice,89);
  assert.equal(campaignPercent(front,christmas.start),40);
  assert.equal(Math.round(sale.price*100),8900*0.6);
  assert.equal(campaignPrice({...front,...sale},christmas.start).price,53.40);
  assert.equal(campaignPrice({...front,...sale},christmas.end).price,59.99);
  assert.equal(campaignPrice({sku:'WPFP1824',price:49},christmas.start).price,49);
  assert.equal(campaignPrice({sku:'NBL5001',price:20},christmas.start).price,16);
  assert.equal(campaignPrice({sku:'NBL5002',price:16.01},christmas.start).price,16.01);
  assert.equal(campaignPrice({sku:'NBL5006',price:130},christmas.start).price,91);
});
test('front pairs unlock 30 percent on selected bulbs without stacking the standalone 20 percent', t => {
  t.mock.method(Date,'now',()=>christmas.start);
  const result = price([item('WPFP1824',5999),item('NBL5001',2000)]).result;
  assert.equal(result.productSubtotalMinor,10900);
  assert.equal(result.discountTotalMinor,4160);
  assert.equal(result.grandTotalMinor,6740);
  assert.equal(result.lines[1]?.totalMinor,1400);
  assert.equal(result.shippingMinor,0);
  assert.equal(result.discounts[0]?.metadata.campaignId,christmas.id);
});
test('removing the pair restores the standalone bulb offer and charges regional delivery', t => {
  t.mock.method(Date,'now',()=>christmas.start);
  assert.equal(price([item('NBL5001',2000)]).result.grandTotalMinor,1900);
  assert.equal(price([item('NBL5001',2000)],north).result.grandTotalMinor,2100);
  assert.equal(price([item('NBL5001',2000)],south).result.grandTotalMinor,2500);
  const singles = price([item('WPFP0021',2700),item('NBL5001',2000)]).result;
  assert.equal(singles.lines[1]?.totalMinor,1600);
  assert.equal(singles.shippingMinor,300);
});
test('multiple quantities round in minor units and general bulbs receive the larger combined discount', t => {
  t.mock.method(Date,'now',()=>christmas.start);
  const result = price([item('WPFP1824',5999),item('NBL5001',2001,3),item('NBL5006',13000)]).result;
  assert.equal(result.lines[1]?.totalMinor,4203);
  assert.equal(result.lines[2]?.totalMinor,7800);
  assert.equal(result.lines.reduce((sum,line)=>sum+line.totalMinor,0),result.grandTotalMinor);
});
test('the $20 unit threshold includes LED, HID and 24V bulbs while quantities cannot qualify cheaper units', t => {
  t.mock.method(Date,'now',()=>christmas.start);
  for (const row of bulbCatalogue.filter(row => row.priceNzd >= 20 && !christmasCoreBulbSkus.includes(row.sku))) {
    const minor = Math.round(row.priceNzd * 100);
    assert.equal(price([item(row.sku,minor)]).result.lines[0]?.totalMinor,Math.round(minor*0.7),row.sku);
    assert.equal(price([item('WPFP1824',5999),item(row.sku,minor)]).result.lines[1]?.totalMinor,Math.round(minor*0.6),row.sku);
  }
  assert.equal(price([item('NBL5205',2000)]).result.lines[0]?.totalMinor,1400);
  assert.equal(price([item('WPFP1824',5999),item('NBL5002',1600,5)]).result.lines[1]?.totalMinor,8000);
  assert.equal(price([item('NBL5001',1999,5)]).result.lines[0]?.totalMinor,9995);
  assert.equal(price([item('WPFP1824',5999),item('NXLB-H11-4P-LP',13000)]).result.lines[1]?.totalMinor,9100);
});
test('canonical bulb details and trusted checkout restore server prices and preserve the selected tier', t => {
  t.mock.method(Date,'now',()=>christmas.start);
  for (const sku of ['NBL5001','NBL5002','NBL5006','NBL5101','NBL5205']) {
    const source = bulbCatalogue.find(row=>row.sku===sku);
    assert.ok(source);
    const variant = {id:'variant-'+sku,product_id:'product-'+sku,sku,price:source.priceNzd,stock:10,active:true,attributes:{}};
    const row = {id:variant.product_id,slug:'bulb-'+sku.toLowerCase(),name:source.title,description:source.subtitle,
      images:source.images,active:true,visibility_status:'public',content_status:'approved',commerce_status:'active',
      checkout_enabled:true,product_attributes:{attributes:{}},detail_sections:[],product_variants:[variant]};
    const detail = mapBulbDetail(row);
    assert.ok(detail);
    const expected = source.priceNzd < 20 ? source.priceNzd : Math.round(source.priceNzd*(christmasCoreBulbSkus.includes(sku)?80:70))/100;
    assert.equal(detail.priceNzd,expected,sku);
    const cart = bulbCartItem(detail,1);
    const trusted = trustedVariant({...cart,price:0.01,regularPrice:0.01},{...variant,product_name:row.name,category_slug:'bulb'});
    assert.ok(trusted);
    assert.equal(trusted.price,expected,sku);
    assert.equal(trusted.regularPrice ?? trusted.price,source.priceNzd,sku);
  }
});
test('the lower three-pair bundle wins over Christmas instead of stacking both', t => {
  t.mock.method(Date,'now',()=>christmas.start);
  const result = price([item('WPFP1824',5999,3)]).result;
  assert.equal(result.grandTotalMinor,14999);
  assert.equal(result.bundleDiscountMinor,2998);
  assert.equal(result.discounts.some(line=>line.metadata.campaignId===christmas.id),true);
  const lines = calculateCartLinePricing([cartLine('WPFP1824',59.99,3)]);
  assert.equal(lines[0]?.baseLineTotal,267);
  assert.equal(lines[0]?.finalLineTotal,149.99);
});
test('Christmas rejects welcome rewards while manual coupons still compete with the automatic offer', t => {
  t.mock.method(Date,'now',()=>christmas.start);
  const welcome = price([item('WPFP1824',5999)],auckland,true).result;
  assert.equal(welcome.grandTotalMinor,5340);
  assert.equal(welcome.welcomeRewardMinor,0);
  assert.equal(welcome.lines[0]?.unitAmountMinor,8900);
  assert.equal(welcome.discountTotalMinor,3560);
  assert.equal(price([item('NBL5002',1600)],auckland,true).result.welcomeRewardMinor,0);
  const offer = price([item('WPFP1824',5999),item('NBL5001',2000)],auckland,true,100).result;
  assert.equal(offer.grandTotalMinor,6740);
  assert.equal(offer.welcomeRewardMinor,0);
  assert.equal(offer.couponDiscountMinor,0);
  const coupon = price([item('WPFP1824',5999)],auckland,false,1000).result;
  assert.equal(coupon.shippingMinor,300);
  assert.equal(coupon.grandTotalMinor,5299);
  assert.equal(coupon.couponDiscountMinor,1000);
  const southern = price([item('WPFP1824',5999)],south,false,1000).result;
  assert.equal(southern.grandTotalMinor,5340);
  assert.equal(southern.couponDiscountMinor,0);
});

function checkoutDependencies(): CheckoutServiceDependencies {
  const set: WiperSet = {id:'pair',sku:'WPFP1824',slug:'pair',name:'Front pair',setType:'front_pair',driverLengthIn:24,
    passengerLengthIn:18,rearLengthIn:null,price:59.99,compareAtPrice:89,active:true,
    commerceStatus:'active',checkoutEnabled:true,purchasable:true,inventoryQuantity:999};
  const bulb = {id:'bulb-id',product_id:'bulb-product',sku:'NBL5001',price:20,stock:999,active:true,
    attributes:{},product_name:'H1 bulb',category_slug:'bulb'};
  const forbidden = async () => {throw Error('No real persistence or payment allowed');};
  return {products:{loadTrustedCartItems:async items=>items.map(line=>line.productId==='wiper_set'
    ? trustedFrontPair(line,set) : trustedLegacyBulb(line,[bulb]))},
    customers:{hasExistingOrders:async()=>false},coupons:{resolveCoupon:async()=>null},
    orders:{createPendingOrder:forbidden,attachStripeSession:forbidden,markCheckoutSessionFailed:forbidden},
    payments:{createCheckoutSession:forbidden},logger:{info(){},error(){}}};
}
test('checkout rejects a forged welcome request without reading eligibility during Christmas',async t=>{
  t.mock.method(Date,'now',()=>christmas.start);
  let reads=0;
  const dependencies=checkoutDependencies();
  dependencies.customers={hasExistingOrders:async()=>{reads++;return false;}};
  const prepared=await prepareCheckout({checkoutRequestId:'paused-welcome',customer:{userId:'old-user',email:'buyer@example.invalid',registeredAt:'2026-10-01T00:00:00Z'},
    welcomeRewardApplied:true,siteUrl:'https://example.invalid',shippingAddress:auckland,items:[cartLine('WPFP1824',0.01)]},dependencies);
  assert.equal(prepared.ok,true);
  if(!prepared.ok)return;
  assert.equal(prepared.value.paymentInput.pricing.welcomeRewardMinor,0);
  assert.equal(prepared.value.paymentInput.pricing.grandTotalMinor,5340);
  assert.equal(prepared.value.pendingOrderInput.rewardState.applied,false);
  assert.equal(reads,0);
});
test('server discards client amounts and native Stripe shipping and discount match the canonical Christmas quote', async t => {
  t.mock.method(Date,'now',()=>christmas.start);
  const command = {checkoutRequestId:'synthetic-christmas',customer:{email:null},welcomeRewardApplied:false,
    siteUrl:'https://example.invalid',shippingAddress:south,items:[cartLine('WPFP1824',0.01),cartLine('NBL5001',0.01)]};
  const prepared = await prepareCheckout(command,checkoutDependencies());
  assert.equal(prepared.ok,true); if (!prepared.ok) return;
  assert.equal(prepared.value.pendingOrderInput.pricing.campaignId,christmas.id);
  assert.equal(prepared.value.paymentInput.pricing.grandTotalMinor,6740);
  const requests: URLSearchParams[] = [];
  const transport: typeof fetch = async (input,init) => {
    const request = new Request(input,init);
    requests.push(new URLSearchParams(await request.text()));
    return Response.json(new URL(request.url).pathname==='/v1/coupons'
      ? {id:'coupon_synthetic_christmas',object:'coupon'}
      : {id:'cs_test_synthetic_christmas',url:'https://checkout.stripe.test/synthetic'});
  };
  const stripe = new Stripe('sk_test_synthetic',{httpClient:Stripe.createFetchHttpClient(transport),maxNetworkRetries:0});
  await createStripeCheckoutSessionAdapter(stripe).createCheckoutSession({...prepared.value.paymentInput,orderId:'synthetic-order',orderNumber:null});
  assert.equal(requests[0]?.get('amount_off'),'4160');
  assert.equal(requests[0]?.get('metadata[campaign_id]'),christmas.id);
  assert.equal(requests[1]?.get('line_items[0][price_data][unit_amount]'),'8900');
  assert.equal(requests[1]?.get('line_items[1][price_data][unit_amount]'),'2000');
  assert.equal(requests[1]?.get('shipping_options[0][shipping_rate_data][fixed_amount][amount]'),'0');
  assert.equal(requests[1]?.get('metadata[pricing_version]'),'2026-12-shipping-v4');
  const alone = await prepareCheckout({...command,items:[cartLine('NBL5001',0.01)]},checkoutDependencies());
  assert.equal(alone.ok,true); if (!alone.ok) return;
  assert.equal(alone.value.paymentInput.pricing.shippingMinor,900);
  assert.equal(alone.value.pendingOrderInput.pricing.total,25);
});
test('shipping uses the discounted merchandise amount with an inclusive $50 boundary', t => {
  t.mock.method(Date,'now',()=>christmas.end);
  for (const destination of [auckland,north,south]) assert.equal(quoteShipping(5000,destination).amountMinor,0);
  assert.equal(quoteShipping(4999,auckland).amountMinor,300);
  assert.equal(quoteShipping(4999,north).amountMinor,500);
  assert.equal(quoteShipping(4999,south).amountMinor,900);
  assert.equal(price([item('OTHER',6000)],south,false,1001).result.grandTotalMinor,5899);
  assert.equal(price([item('OTHER',6000)],south,false,1000).result.grandTotalMinor,5000);
});
test('postcodes determine the island and rural addresses receive the same published rates', () => {
  assert.equal(shippingZone({...auckland,postcode:'0799'}),'auckland');
  assert.equal(shippingZone({...south,region:'Auckland',city:'Auckland'}),'south-island');
  assert.equal(shippingZone({...north,postcode:'0110'}),'north-island');
  assert.equal(shippingZone({...auckland,postcode:'2345'}),'auckland');
  assert.equal(shippingZone({...north,postcode:'2345'}),'north-island');
  assert.equal(shippingZone({...auckland,region:'',city:'Manukau',postcode:'2345'}),'auckland');
  assert.equal(shippingZone({...north,region:undefined,city:undefined}),'north-island');
  assert.equal(shippingZone({...south,postcode:'8942'}),'south-island');
  assert.equal(shippingZone({...auckland,country:'AU'}),null);
  assert.equal(shippingZone({...auckland,postcode:'101'}),null);
  assert.equal(shippingZone(),null);
  assert.equal(quoteShipping(2000).amountMinor,null);
  assert.equal(quoteShipping(5000).amountMinor,0);
});
test('cart, checkout and line totals reconcile using trusted regular prices', t => {
  t.mock.method(Date,'now',()=>christmas.start);
  const items = [cartLine('WPFP1824',59.99),cartLine('NBL5001',20)];
  const pricing = calculateCartPricing(items.map(currentCartItem),{destination:south});
  const total = calculateOrderTotals(pricing,0,south);
  assert.equal(total.grandTotal,67.40);
  assert.equal(pricing.lineAmounts?.[1]?.total,14);
  assert.equal(total.discount,41.60);
  const bulb = calculateCartPricing([cartLine('NBL5001',20)]);
  assert.equal(calculateOrderTotals(bulb).shippingPending,true);
  assert.equal(calculateOrderTotals(bulb,0,north).grandTotal,21);
  const empty = calculateCartPricing([]);
  assert.equal(empty.productsSubtotal,0);
});
test('cart estimates pause welcome coupons and select the same manual-coupon offer as server checkout', t => {
  t.mock.method(Date,'now',()=>christmas.start);
  const items = [cartLine('WPFP1824',59.99)];
  const welcome = calculateCartPricing(items,{welcomeRewardEligible:true,destination:auckland});
  assert.equal(calculateOrderTotals(welcome,6,auckland).grandTotal,53.40);
  const coupon = calculateCartPricing(items,{couponDiscount:10,destination:auckland});
  assert.equal(calculateOrderTotals(coupon,10,auckland).grandTotal,52.99);
  const southern = calculateCartPricing(items,{couponDiscount:10,destination:south});
  assert.equal(calculateOrderTotals(southern,10,south).grandTotal,53.40);
});
test('invalid regular prices and delivery contexts fail validation', t => {
  t.mock.method(Date,'now',()=>christmas.start);
  assert.throws(()=>price([{...item('NBL5001',1600),regularUnitAmountMinor:-1}]),/ordinary price/);
  assert.throws(()=>price([item('NBL5001',1600)],{...auckland,postcode:'x'}),/destination/);
});

function saved(pricingVersion = '2026-12-shipping-v4', merchandise = 1600): SavedCheckout {
  return {order:{orderId:'order',sessionId:'cs_live_synthetic',stage:'30m',email:'sample@example.invalid',shippingAddress:auckland,deliveryRevision:0},
    checkout:{pricingVersion,checkoutUrl:'https://checkout.stripe.test/synthetic',expiresAt:Date.now()+3600000,currency:'nzd',totalMinor:merchandise+300,
      items:[{name:'Bulb',quantity:1,lineTotalMinor:merchandise,imageUrl:null}]}};
}
test('saved delivery changes cannot reuse a lower frozen regional rate', async () => {
  let writes = 0;
  const run = makeSaveSavedDelivery({read:async()=>({ok:true,value:saved()}),tokenHash:value=>value,
    repository:{save:async()=>{writes++;return 'saved';}}});
  assert.deepEqual(await run('token',{orderId:'order',revision:0,shippingAddress:south}),{ok:false,error:'SAVED_SHIPPING_CHANGED'});
  assert.equal(writes,0);
  assert.equal((await run('token',{orderId:'order',revision:0,shippingAddress:{...auckland,postcode:'0620'}})).ok,true);
});
test('saved free-shipping orders and legacy quotes retain their delivery editing behavior', async () => {
  for (const record of [saved('2026-12-shipping-v4',5000),saved('2026-11-non-gst-v3')]) {
    const run = makeSaveSavedDelivery({read:async()=>({ok:true,value:record}),tokenHash:value=>value,repository:{save:async()=> 'saved'}});
    assert.equal((await run('token',{orderId:'order',revision:0,shippingAddress:south})).ok,true);
  }
});
