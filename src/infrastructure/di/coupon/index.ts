import Stripe from 'stripe';
import {makeValidateCoupon} from '../../../application/coupon';
import {makeCouponHandler} from '../../../interface/coupon';
import {createStripeCouponAdapter} from '@/lib/infrastructure/stripe/coupon.adapter';
export const couponPOST=makeCouponHandler(makeValidateCoupon(()=>{
  const secret=process.env.STRIPE_SECRET_KEY;
  return secret?createStripeCouponAdapter(new Stripe(secret)):null;
}));
