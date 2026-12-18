import {quoteCoupon,type CouponRepository,type CouponError,type CouponQuote} from '../../domain/coupon';
import type {Result} from '../../domain/result';
export function makeValidateCoupon(repository:()=>CouponRepository|null){
  return async(code:string,amount:number):Promise<Result<CouponQuote,CouponError>>=>{
    try{
      const coupons=repository();if(!coupons)return {ok:false,error:{code:'COUPON_UNAVAILABLE'}};
      const coupon=await coupons.resolveCoupon(code),quote=coupon?quoteCoupon(coupon,amount):null;
      return quote?{ok:true,value:quote}:{ok:false,error:{code:'COUPON_INVALID'}};
    }catch{return {ok:false,error:{code:'COUPON_UNAVAILABLE'}};}
  };
}
