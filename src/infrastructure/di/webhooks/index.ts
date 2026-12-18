import Stripe from 'stripe';
import {processStripeEvent,retryStripeWebhookEvent} from '@/lib/application/webhooks';
import {constructStripeWebhookEvent,createStripeEventRetrieval,stripeWebhookDecoders} from '@/lib/infrastructure/stripe';
import {createSupabaseStripeWebhookEventRepository,createSupabaseOrderFinalisationRepository,createSupabaseOrderEmailService,
  createSupabaseWebhookRecoveryRepository} from '@/lib/infrastructure/supabase';
import {inventoryWebhook,inventoryPayments} from '../inventory';
import {serviceDatabase} from '../database';
import {orderEmailDelivery} from '../order-email-delivery';
import {emailAddresses} from '@/src/infrastructure/di/mail-config';
import {webhookCustomers} from '../account-commerce';
import {makeStripeWebhookHandler} from '../../../interface/webhooks';
import {normalizeWebhookError,type StripeWebhookDependencies,type StripeWebhookProcessingResult,type WebhookApplicationError} from '@/lib/domain/webhooks';
import type {Result} from '../../../domain/result';
import {stripeAnalyticsEvent} from '../../../interface/site-analytics';
import {recordProviderAnalytics} from '../site-analytics';
import {queueCapiPurchase} from '../meta-capi';

export function paymentProvider(){
  const key=process.env.STRIPE_SECRET_KEY;
  if(!key)throw new Error('Stripe is not configured.');
  return new Stripe(key);
}
function dependencies():StripeWebhookDependencies {
  return {decoders:stripeWebhookDecoders,inventory:inventoryWebhook,events:createSupabaseStripeWebhookEventRepository({database:serviceDatabase}),
    orders:createSupabaseOrderFinalisationRepository({database:serviceDatabase,inventory:inventoryPayments}),customers:webhookCustomers,
    emails:createSupabaseOrderEmailService({database:serviceDatabase,delivery:orderEmailDelivery,alertRecipient:emailAddresses.orders}),logger:console};
}
export async function retryWebhook(input:{stripeEventId:string}):Promise<Result<StripeWebhookProcessingResult,WebhookApplicationError>>{
  try{return await retryStripeWebhookEvent(input,{...dependencies(),recovery:createSupabaseWebhookRecoveryRepository({database:serviceDatabase}),stripeEvents:createStripeEventRetrieval(paymentProvider())});}
  catch(error){return {ok:false,error:normalizeWebhookError(error)};}
}
export const stripeWebhookPOST=makeStripeWebhookHandler({
  configured:()=>Boolean(process.env.STRIPE_SECRET_KEY&&process.env.STRIPE_WEBHOOK_SECRET),
  verify(body,signature){
    const secret=process.env.STRIPE_WEBHOOK_SECRET;
    if(!secret)throw new Error('Webhook verification is unavailable.');
    return constructStripeWebhookEvent(paymentProvider(),body,signature,secret);
  },
  async process(command){
    const outcome = await processStripeEvent(command,dependencies());
    queueCapiPurchase(command);
    const event = stripeAnalyticsEvent(command);
    if (event) recordProviderAnalytics(event);
    if (event && (!outcome.ok || ['failed_retryable','failed_terminal'].includes(outcome.value.status))) {
      recordProviderAnalytics({...event, id: `sync:${command.id}`, name: 'payment_sync_error', reason: 'webhook_processing_failed'});
    }
    return outcome;
  },
});
