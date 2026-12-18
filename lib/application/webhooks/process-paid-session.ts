import {WebhookApplicationError,normalizeWebhookError,paymentIntentId,reconcilePaidSession,invoiceSnapshot,sourceLineKeys,
 type StripeCheckoutSessionLike,type StripeWebhookEventCommand,type StripeWebhookDependencies,type StripeWebhookProcessingResult,type StripeWebhookLogger} from '@/lib/domain/webhooks';
import type {Result} from '@/src/domain/result';
export async function processPaidSession(command:StripeWebhookEventCommand,session:StripeCheckoutSessionLike,deps:StripeWebhookDependencies):Promise<Result<StripeWebhookProcessingResult,WebhookApplicationError>>{
 const logger=deps.logger??console;
 try{
  if(session.payment_status!=='paid')return {ok:true,value:{received:true,status:'processed_deferred'}};
  const order=await deps.orders.findOrderByStripeIdentifiers({orderId:session.metadata?.order_id,stripeSessionId:session.id,stripePaymentIntentId:paymentIntentId(session)});
  if(!order)return {ok:false,error:new WebhookApplicationError('WEBHOOK_ORDER_NOT_FOUND','Internal order could not be resolved.',false,{stripeSessionId:session.id,orderId:session.metadata?.order_id})};
  const checked=reconcilePaidSession(order,session,command.id);
  if(!checked.ok)return checked;
  const finalised=await deps.orders.finalisePaidOrder({order,session,invoice:invoiceSnapshot(session.invoice),sourceLineKeys:sourceLineKeys(order.itemsSnapshot)});
  if(finalised.inventoryReview)return {ok:true,value:{received:true,status:'processed_deferred',orderId:finalised.orderId}};
  const context={stripeEventId:command.id,orderId:finalised.orderId};
  await runNonCritical('customer_enrichment',()=>deps.customers.enrichFromFinalisedOrder(finalised),logger,context);
  await deps.emails.sendOrderConfirmation(finalised);
  await runNonCritical('new_order_alert',()=>deps.emails.sendNewOrderAlert(finalised),logger,context);
  return {ok:true,value:{received:true,status:'processed',orderId:finalised.orderId}};
 }catch(error){return {ok:false,error:normalizeWebhookError(error)};}
}
async function runNonCritical(name:string,work:()=>Promise<unknown>,logger:StripeWebhookLogger,context:Record<string,unknown>){
 try{await work();}catch{logger.error('stripe_webhook.non_critical_failed.'+name,context);}
}
