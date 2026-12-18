import {WebhookApplicationError,normalizeWebhookError,type StripeWebhookDependencies,type StripeWebhookRecoveryRepository,type StripeEventRetrieval,type StripeWebhookProcessingResult} from '@/lib/domain/webhooks';
import type {Result} from '@/src/domain/result';
import {processStripeEvent} from './process-stripe-event';
export async function retryStripeWebhookEvent(input:{stripeEventId:string},deps:StripeWebhookDependencies&{recovery:StripeWebhookRecoveryRepository;stripeEvents:StripeEventRetrieval}):Promise<Result<StripeWebhookProcessingResult,WebhookApplicationError>>{
 try{
  const check=await deps.recovery.canRetryWebhookEvent(input.stripeEventId);
  if(!check.ok)return {ok:false,error:new WebhookApplicationError('WEBHOOK_RECONCILIATION_ERROR','Webhook event is not retryable.',false,{stripeEventId:input.stripeEventId})};
  const event=await deps.stripeEvents.retrieveEvent(input.stripeEventId);
  if(!event)return {ok:false,error:new WebhookApplicationError('INFRASTRUCTURE_RETRYABLE','Stripe event could not be retrieved.',true,{stripeEventId:input.stripeEventId})};
  return await processStripeEvent(event,deps);
 }catch(error){return {ok:false,error:normalizeWebhookError(error)};}
}
