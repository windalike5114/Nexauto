import type {CouponBenefit} from '@/lib/domain/pricing';
export interface CouponRepository {resolveCoupon(code:string):Promise<CouponBenefit|null>}
export type CouponQuote={code:string;discount:number;label:string;benefit?:CouponBenefit};
export type CouponError={code:'COUPON_INVALID'|'COUPON_UNAVAILABLE'};
export function quoteCoupon(coupon:CouponBenefit,amount:number):CouponQuote|null{
  const {percentOff,amountOffMinor}=coupon;
  if(!Number.isFinite(amount)||amount<0||!coupon.code.trim()||!coupon.label.trim())return null;
  if(percentOff!==undefined&&(!Number.isFinite(percentOff)||percentOff<=0||percentOff>100))return null;
  if(amountOffMinor!==undefined&&(!Number.isSafeInteger(amountOffMinor)||amountOffMinor<=0))return null;
  if(!percentOff&&!amountOffMinor)return null;
  const minor=Math.round(amount*100);
  const discount=Math.min(minor,percentOff?Math.round(minor*percentOff/100):amountOffMinor??0)/100;
  return {code:coupon.code,discount,label:coupon.label,...(coupon.stackWithChristmas===true?{benefit:coupon}:{})};
}
