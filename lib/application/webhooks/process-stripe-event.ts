import {normalizeWebhookError,type StripeWebhookDependencies,type StripeWebhookEventCommand,type StripeWebhookProcessingResult,type WebhookApplicationError} from '@/lib/domain/webhooks';
import type {Result} from '@/src/domain/result';
import {processClaimedEvent} from './process-claimed-event';
type Processing=Result<StripeWebhookProcessingResult,WebhookApplicationError>;
export async function processStripeEvent(command:StripeWebhookEventCommand,deps:StripeWebhookDependencies):Promise<Processing>{
 try{
  const identifiers=deps.decoders.identifiers(command.data.object);
  const claim=await deps.events.claimEvent({stripeEventId:command.id,eventType:command.type,...identifiers,processingLeaseMinutes:10});
  if(claim.claimStatus==='already_processed')return {ok:true,value:{received:true,status:'already_processed'}};
  if(claim.claimStatus==='already_processing')return {ok:true,value:{received:true,status:'already_processing'}};
  if(claim.claimStatus!=='claimed')return {ok:true,value:{received:true,status:'failed_terminal'}};
  const outcome=await processClaimedEvent(command,deps);
  return recordOutcome(command,outcome,deps);
 }catch(error){return {ok:false,error:normalizeWebhookError(error)};}
}
async function recordOutcome(command:StripeWebhookEventCommand,outcome:Processing,deps:StripeWebhookDependencies):Promise<Processing>{
 const error=outcome.ok?null:outcome.error;
 const orderId=outcome.ok?outcome.value.orderId:typeof error?.context.orderId==='string'?error.context.orderId:undefined;
 const status=outcome.ok?(outcome.value.status==='processed_deferred'?'processed_deferred':'processed'):error?.retryable?'failed_retryable':'failed_terminal';
 try{
  await deps.events.completeEvent({stripeEventId:command.id,status,relatedOrderId:orderId,errorSummary:error?.message,retryable:error?.retryable??false});
  if(error)(deps.logger??console).error('stripe_webhook.failed',{stripeEventId:command.id,eventType:command.type,code:error.code,retryable:error.retryable,context:error.context});
  return {ok:true,value:{received:true,status,orderId}};
 }catch(failure){return {ok:false,error:normalizeWebhookError(failure)};}
}
