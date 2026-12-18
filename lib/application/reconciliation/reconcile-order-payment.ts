import {compareOrderPayment,type PaymentReconciliationRepository,type PaymentReconciliationResult} from '@/lib/domain/reconciliation';
import type {Result} from '@/src/domain/result';
export async function reconcileOrderPayment(input:{orderId?:string;stripeSessionId?:string},deps:{repository:PaymentReconciliationRepository}):Promise<Result<PaymentReconciliationResult,{code:'RECONCILIATION_UNAVAILABLE'}>>{
 try{
  const order=await deps.repository.findOrder(input);
  if(!order)return {ok:true,value:{status:'internal_missing',reason:'Internal order was not found.'}};
  if(!order.stripeSessionId)return {ok:true,value:{status:'manual_review_required',orderId:order.id,internalStatus:order.status,reason:'Order has no Stripe session ID.'}};
  const session=await deps.repository.retrieveStripeSession(order.stripeSessionId);
  return {ok:true,value:session?compareOrderPayment(order,session):{status:'stripe_missing',orderId:order.id,stripeSessionId:order.stripeSessionId}};
 }catch{return {ok:false,error:{code:'RECONCILIATION_UNAVAILABLE'}};}
}
