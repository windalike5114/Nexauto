import {WebhookApplicationError,normalizeWebhookError,paymentIntentId,type StripeWebhookEventCommand,type StripeWebhookDependencies,type StripeWebhookProcessingResult} from '@/lib/domain/webhooks';
import type {Result} from '@/src/domain/result';
import {processPaidSession} from './process-paid-session';
type Processing=Result<StripeWebhookProcessingResult,WebhookApplicationError>;
const deferred=(orderId?:string|null):Processing=>({ok:true,value:{received:true,status:'processed_deferred',orderId}});
export async function processClaimedEvent(command:StripeWebhookEventCommand,deps:StripeWebhookDependencies):Promise<Processing>{
 try{
  if(command.type==='checkout.session.completed'||command.type==='checkout.session.async_payment_succeeded'){
   const session=deps.decoders.session(command.data.object);
   return session?await processPaidSession(command,session,deps):invalid(command.type);
  }
  if(command.type==='checkout.session.expired'||command.type==='checkout.session.async_payment_failed')return await processSessionEnd(command,deps);
  if(command.type==='payment_intent.payment_failed'){
   const intent=deps.decoders.intent(command.data.object);
   if(!intent)return invalid(command.type);
   await deps.orders.markPaymentFailed({orderId:intent.metadata?.order_id,stripePaymentIntentId:intent.id,reason:intent.last_payment_error?.message??'payment_intent_failed'});
   return deferred(intent.metadata?.order_id??null);
  }
  if((command.type==='refund.created'||command.type==='refund.updated')&&deps.inventory)await deps.inventory.refundEvent(command.data.object);
  return deferred();
 }catch(error){return {ok:false,error:normalizeWebhookError(error)};}
}
async function processSessionEnd(command:StripeWebhookEventCommand,deps:StripeWebhookDependencies):Promise<Processing>{
 const session=deps.decoders.session(command.data.object);
 if(!session)return invalid(command.type);
 const identity={orderId:session.metadata?.order_id,stripeSessionId:session.id,stripePaymentIntentId:paymentIntentId(session)};
 if(command.type==='checkout.session.async_payment_failed'){
  await deps.orders.markPaymentFailed({...identity,reason:'async_payment_failed'});return deferred(identity.orderId??null);
 }
 const order=await deps.orders.findOrderByStripeIdentifiers(identity);
 if(order)await deps.orders.markCheckoutExpired({orderId:order.id,stripeSessionId:session.id});
 return deferred(order?.id??null);
}
function invalid(eventType:string):Processing{return {ok:false,error:new WebhookApplicationError('WEBHOOK_RECONCILIATION_ERROR','Stripe event does not contain the expected payment object.',false,{eventType})};}
