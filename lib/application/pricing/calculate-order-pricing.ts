import {computeOrderPricing,type PricingInput,type CalculatedOrderPricing} from '@/lib/domain/pricing';
import type {Result} from '@/src/domain/result';
export function calculateOrderPricing(input:PricingInput):Result<CalculatedOrderPricing,{code:'PRICING_INVALID'}>{
  try{return {ok:true,value:computeOrderPricing(input)};}
  catch{return {ok:false,error:{code:'PRICING_INVALID'}};}
}
