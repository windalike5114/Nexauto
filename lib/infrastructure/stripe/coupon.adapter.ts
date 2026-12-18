import type Stripe from 'stripe';
import {z} from 'zod';
import type {CheckoutCouponAdapter} from '@/lib/domain/checkout';
import type {CouponBenefit} from '@/lib/domain/pricing';
const promotion=z.object({code:z.string(),coupon:z.object({valid:z.boolean(),
  percent_off:z.number().positive().max(100).nullable().optional(),amount_off:z.number().int().positive().nullable().optional(),
  currency:z.string().nullable().optional(),metadata:z.record(z.string(),z.string()).optional()})});
const promotions=z.object({data:z.array(promotion).max(1)});
export function createStripeCouponAdapter(stripe:Stripe):CheckoutCouponAdapter{
  return {async resolveCoupon(code){
    const response=promotions.parse(await stripe.promotionCodes.list({active:true,code,limit:1}));
    const found=response.data[0];
    return found?.coupon.valid?normalizeCouponBenefit(found):null;
  }};
}
function normalizeCouponBenefit(found:z.infer<typeof promotion>):CouponBenefit|null{
  const coupon=found.coupon;
  const stacking=coupon.metadata?.nexauto_stack_with_christmas==='true'?{stackWithChristmas:true}:{};
  if(coupon.percent_off)return {code:found.code,label:`${coupon.percent_off}% off`,percentOff:coupon.percent_off,...stacking};
  if(coupon.amount_off&&coupon.currency?.toLowerCase()==='nzd')return {
    code:found.code,label:`${coupon.currency.toUpperCase()} ${(coupon.amount_off/100).toFixed(2)} off`,amountOffMinor:coupon.amount_off,...stacking};
  return null;
}
