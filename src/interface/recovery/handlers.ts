import {privateJson} from '../http';
import {recoveryBody} from './body';
import {emailRetrySchema,webhookRetrySchema,reconciliationSchema} from './schemas';
import type {RecoveryActions} from './contracts';
export function makeRecoveryHandlers(actions:RecoveryActions){
  return {
    webhooksGET:async(request:Request)=>{
      const denied=actions.authorize(request);if(denied)return denied;
      const result=await actions.listWebhooks();
      return result.ok?privateJson({events:result.value}):privateJson({error:'Recovery data is temporarily unavailable.'},503);
    },
    webhooksPOST:(request:Request)=>retryWebhooks(request,actions),
    emailsPOST:(request:Request)=>retryEmails(request,actions),
    reconciliationPOST:async(request:Request)=>{
      const denied=actions.authorize(request);if(denied)return denied;
      if(!actions.paymentsReady())return privateJson({error:'Stripe is not configured.'},503);
      const body=await recoveryBody(request,reconciliationSchema);if(!body.ok)return body.error;
      const result=await actions.reconcile(body.value);
      return result.ok?privateJson(result.value):privateJson({error:'Reconciliation is temporarily unavailable.'},503);
    },
  };
}
async function retryWebhooks(request:Request,actions:RecoveryActions){
  const denied=actions.authorize(request);if(denied)return denied;
  if(!actions.paymentsReady())return privateJson({error:'Stripe is not configured.'},503);
  const body=await recoveryBody(request,webhookRetrySchema);if(!body.ok)return body.error;
  const ids=body.value.stripeEventIds??(body.value.stripeEventId?[body.value.stripeEventId]:[]),results=[];
  for(const stripeEventId of ids){
    const result=await actions.retryWebhook({stripeEventId});
    if(!result.ok){results.push({stripeEventId,status:'failed'});continue;}
    await actions.audit({eventType:'webhook_retry',entityType:'stripe_webhook_event',entityId:stripeEventId,actorType:'system',
      summary:'Webhook recovery retry executed.',metadata:{result:result.value.status}});
    results.push({stripeEventId,status:result.value.status});
  }
  return privateJson({processed:results.length,results});
}
async function retryEmails(request:Request,actions:RecoveryActions){
  const denied=actions.authorize(request);if(denied)return denied;
  const body=await recoveryBody(request,emailRetrySchema);if(!body.ok)return body.error;
  const ids=body.value.orderIds??[body.value.orderId],results=[];
  for(const orderId of ids){
    const result=await actions.retryEmail({orderId});
    if(!result.ok){results.push({orderId:orderId??null,status:'failed'});continue;}
    await actions.audit({eventType:'email_retry',entityType:'order',entityId:orderId??result.value.emailEventId,actorType:'system',
      summary:'Order confirmation email retry executed.',metadata:{result:result.value.status}});
    results.push({orderId:orderId??null,status:result.value.status});
  }
  return privateJson({processed:results.length,results});
}
