import {normalizeWebhookError,type WebhookApplicationError,type RecoverableWebhookRepository,type RecoverableWebhookEvent} from '@/lib/domain/webhooks';
import type {Result} from '@/src/domain/result';
export async function listRecoverableWebhookEvents(input:{limit?:number},deps:{repository:RecoverableWebhookRepository}):Promise<Result<RecoverableWebhookEvent[],WebhookApplicationError>>{
 try{return {ok:true,value:await deps.repository.listRecoverableWebhookEvents({limit:Math.min(Math.max(input.limit??10,1),25)})};}
 catch(error){return {ok:false,error:normalizeWebhookError(error)};}
}
