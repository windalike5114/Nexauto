import test from 'node:test';
import type {TestContext} from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';
import {z} from 'zod';
import {computeOrderPricing} from '@/lib/domain/pricing';
import {buildPreparedCheckout,type StripeCheckoutSessionAdapterInput} from '@/lib/domain/checkout';
import {buildStripeSessionParams,createStripeCheckoutSessionAdapter} from '@/lib/infrastructure/stripe/create-checkout-session';
import {makeFrozenPaymentParser} from '@/src/interface/checkout';
import {cartDrawerAmounts} from '@/src/interface/cart';

function checkout(qty=1,welcome=true,manual=false):StripeCheckoutSessionAdapterInput {
  const cartItem={productId:'wiper_set',variantId:'pair',sku:'WPFP1824',name:'Front pair',category:'wiper',price:59.99,qty,bundleEligible:true,bundleCategory:'front-wiper-pair',attributes:{}};
  const pricing=computeOrderPricing({currency:'nzd',items:[{productId:cartItem.productId,variantId:cartItem.variantId,sku:cartItem.sku,name:cartItem.name,category:cartItem.category,
    quantity:qty,unitAmountMinor:5999,bundleEligible:true,bundleCategory:'front-wiper-pair',attributes:{}}],customer:{welcomeRewardEligible:welcome},
    coupon:manual?{code:'SAVE5',amountOffMinor:500,label:'Save five'}:undefined,shipping:{country:'NZ',promotionalFreeShipping:true,standardShippingMinor:800}});
  const command={checkoutRequestId:'generic-discount-fixture',items:[cartItem],welcomeRewardApplied:welcome,customer:{email:null},siteUrl:'https://example.test',
    shippingAddress:{recipientName:'Synthetic Buyer',phone:'0210000000',line1:'1 Test Road',suburb:'Rural',city:'Auckland',postcode:'0799',country:'NZ',source:'manual'}} satisfies Parameters<typeof buildPreparedCheckout>[0];
  const prepared=buildPreparedCheckout(command,[cartItem],pricing,undefined,welcome,new Map());
  return {...prepared.paymentInput,orderId:'11111111-1111-4111-8111-111111111111',orderNumber:'NX-SYNTHETIC'};
}
function inactive(t:TestContext) {
  t.mock.method(Date,'now',()=>Date.parse('2026-12-26T00:00:00Z'));
}
test('discount summary uses one reusable total including campaign and independent reductions',()=>{
  const amounts=cartDrawerAmounts({subtotal:89,shipping:0,gstIncluded:0,orderTotal:89,discount:45.6,campaignDiscount:35.6,grandTotal:43.4});
  assert.deepEqual(amounts,{subtotal:'$89.00',discount:'$45.60',shipping:'FREE',total:'$43.40',gst:'$0.00'});
});
test('ordinary welcome coupon, bundle and manual code keep separate payable discounts after the campaign',t=>{
  inactive(t);
  for(const [qty,welcome,manual,discount,total]of [[1,true,false,600,5399],[2,false,false,999,10999],[1,false,true,500,5499],[2,true,true,2599,9399]] satisfies Array<[number,boolean,boolean,number,number]>){
    const input=checkout(qty,welcome,manual);
    assert.equal(input.discountPresentation,'separate');
    const params=buildStripeSessionParams({...input,checkoutDiscountCouponId:'coupon_synthetic'});
    const item=params.line_items?.[0];assert.ok(item);
    assert.equal(item.quantity,qty);assert.equal(item.price_data?.unit_amount,5999);
    assert.equal(input.pricing.discountTotalMinor,discount);assert.equal(input.pricing.grandTotalMinor,total);
    assert.equal(5999*qty-discount,total);
    assert.deepEqual(params.discounts,[{coupon:'coupon_synthetic'}]);
    assert.doesNotMatch(item.price_data?.product_data?.description??'',/Black Friday/);
  }
});
test('fixed coupon has a generic name, exact total deduction and repeat-safe per-order identity',async t=>{
  inactive(t);
  const requests:Array<{path:string;body:URLSearchParams;idempotency:string|null}>=[];
  const transport:typeof fetch=async(input,init)=>{
    const request=new Request(input,init),url=new URL(request.url);
    const body=new URLSearchParams(await request.text());
    requests.push({path:url.pathname,body,idempotency:request.headers.get('idempotency-key')});
    if(url.pathname==='/v1/checkout/sessions'&&body.has('allow_promotion_codes')&&body.has('discounts[0][coupon]')){
      return Response.json({error:{type:'invalid_request_error',message:'You may only specify one of these parameters: allow_promotion_codes, discounts.'}},{status:400});
    }
    return Response.json(url.pathname==='/v1/coupons'?{id:'coupon_generic',object:'coupon'}:{id:'cs_test_generic',url:'https://checkout.stripe.com/c/pay/cs_test_generic'});
  };
  const stripe=new Stripe('sk_test_synthetic',{httpClient:Stripe.createFetchHttpClient(transport),maxNetworkRetries:0});
  await createStripeCheckoutSessionAdapter(stripe).createCheckoutSession(checkout(2,true,true));
  assert.equal(requests[0]?.body.get('name'),'Discount');assert.equal(requests[0]?.body.get('amount_off'),'2599');
  assert.equal(requests[0]?.body.get('max_redemptions'),'1');
  assert.equal(requests[0]?.idempotency,'order-discount:11111111-1111-4111-8111-111111111111');
  assert.equal(requests[1]?.body.get('line_items[0][quantity]'),'2');
  assert.equal(requests[1]?.body.get('line_items[0][price_data][unit_amount]'),'5999');
  assert.equal(requests[1]?.body.get('discounts[0][coupon]'),'coupon_generic');
});
test('older frozen quotes retain their original net line pricing while new quotes preserve the separate display flag',t=>{
  inactive(t);
  const current=checkout();
  const {discountPresentation,...legacy}=current;
  const parse=makeFrozenPaymentParser({cart:z.object({}).passthrough(),pricing:z.object({}).passthrough(),shipping:z.object({}).passthrough()});
  assert.equal(parse(JSON.stringify(current)).discountPresentation,'separate');
  assert.equal(parse(JSON.stringify(legacy)).discountPresentation,undefined);
  const oldParams=buildStripeSessionParams(legacy),oldLine=oldParams.line_items?.[0];
  assert.equal(oldLine?.quantity,1);assert.equal(oldLine?.price_data?.unit_amount,5399);
  assert.equal(oldParams.discounts,undefined);
  assert.throws(()=>buildStripeSessionParams(current),/discount is missing/);
  assert.equal(discountPresentation,'separate');
});
test('orders without a discount need no native coupon and never fabricate a deduction',t=>{
  inactive(t);
  const current=checkout(1,false),params=buildStripeSessionParams(current);
  assert.equal(current.pricing.discountTotalMinor,0);assert.equal(params.discounts,undefined);
  assert.equal(params.line_items?.[0]?.price_data?.unit_amount,5999);
});
