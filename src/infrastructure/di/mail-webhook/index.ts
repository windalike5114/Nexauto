import {Webhook} from 'svix';
import {makeMailWebhook} from '../../../interface/mail';
import {recordEmailDelivery} from '../mail';
export const mailWebhookPOST=makeMailWebhook({configured:()=>Boolean(process.env.RESEND_WEBHOOK_SECRET),
  verify:(body,headers)=>new Webhook(process.env.RESEND_WEBHOOK_SECRET??'').verify(body,headers),record:recordEmailDelivery});
