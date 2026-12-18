import {z} from 'zod';
import type {makeValidateCoupon} from '../../application/coupon';
import {isSameOrigin,privateJson,readJsonBody} from '../http';
const command=z.object({code:z.string().trim().min(1).max(64),amount:z.number().finite().nonnegative().max(1000000)}).strict();
export function makeCouponHandler(validate:ReturnType<typeof makeValidateCoupon>){
  return async(request:Request)=>{
    if(!isSameOrigin(request))return privateJson({error:'Cross-site request rejected.'},403);
    const body=await readJsonBody(request,2048);
    const parsed=command.safeParse(body.ok?body.value:null);
    if(!parsed.success)return privateJson({error:'Enter a coupon code and valid cart amount.'},400);
    const result=await validate(parsed.data.code,parsed.data.amount);
    if(result.ok)return privateJson(result.value);
    return result.error.code==='COUPON_INVALID'?privateJson({error:'Coupon code is not valid or has expired.'},400):
      privateJson({error:'Coupon validation is temporarily unavailable.'},503);
  };
}
