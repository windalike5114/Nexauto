import {z} from 'zod';
import {readTextBody,privateJson} from '../http';
import type {Result} from '../../domain/result';
import type {StripeWebhookEventCommand,StripeWebhookProcessingResult,WebhookApplicationError} from '@/lib/domain/webhooks';
type Actions={configured():boolean;verify(body:string,signature:string):StripeWebhookEventCommand;
  process(command:StripeWebhookEventCommand):Promise<Result<StripeWebhookProcessingResult,WebhookApplicationError>>};
export function makeStripeWebhookHandler(actions:Actions){
  return async(request:Request)=>{
    if(!actions.configured())return privateJson({error:'Stripe webhook is not configured.'},503);
    const signature=z.string().min(1).max(1024).safeParse(request.headers.get('stripe-signature'));
    if(!signature.success)return privateJson({error:'Missing or invalid Stripe signature.'},400);
    const body=await readTextBody(request,1048576);
    if(!body.ok)return privateJson({error:'Invalid Stripe payload.'},body.error==='BODY_TOO_LARGE'?413:400);
    let command:StripeWebhookEventCommand;
    try{command=actions.verify(body.value,signature.data);}catch{return privateJson({error:'Invalid Stripe signature or payload.'},400);}
    const result=await actions.process(command);
    return result.ok?privateJson(result.value):privateJson({error:'Webhook processing is temporarily unavailable.'},503);
  };
}
