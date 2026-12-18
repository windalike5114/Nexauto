import type Stripe from 'stripe';
import type {StripeCheckoutSessionAdapterInput} from '@/lib/domain/checkout';

function campaignDiscount(input:StripeCheckoutSessionAdapterInput) {
  return input.pricing.discounts?.find(discount=>typeof discount.metadata.campaignId==='string');
}
export function usesSeparateDiscount(input:StripeCheckoutSessionAdapterInput) {
  return input.discountPresentation==='separate'||Boolean(campaignDiscount(input));
}
export async function createCheckoutDiscountCoupon(stripe:Stripe,input:StripeCheckoutSessionAdapterInput) {
  if(!usesSeparateDiscount(input)||!input.pricing.discountTotalMinor)return undefined;
  const campaign=campaignDiscount(input);
  const key=input.discountPresentation==='separate'?'order-discount':'campaign-discount';
  const coupon=await stripe.coupons.create({
    name:'Discount',amount_off:input.pricing.discountTotalMinor,currency:'nzd',duration:'once',max_redemptions:1,
    metadata:{order_id:input.orderId,...(campaign?{campaign_id:String(campaign.metadata.campaignId)}:{})},
  }, {idempotencyKey:`${key}:${input.orderId}`});
  return coupon.id;
}
