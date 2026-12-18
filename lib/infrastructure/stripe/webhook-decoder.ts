import {z} from 'zod';
import type {WebhookDecoders} from '@/lib/domain/webhooks';
const record=z.record(z.string(),z.unknown());
const text=z.string().nullable().optional();
const metadata=z.record(z.string(),z.string()).nullable().optional();
const intentReference=z.union([z.string(),z.object({id:text})]).nullable().optional();
const session=z.object({id:z.string().min(1),object:z.literal('checkout.session'),metadata,payment_status:text,status:text,currency:text,
  amount_total:z.number().finite().nullable().optional(),amount_subtotal:z.number().finite().nullable().optional(),customer_email:text,
  customer_details:z.object({email:text,name:text,address:record.nullable().optional()}).nullable().optional(),
  shipping_details:z.object({address:record.nullable().optional()}).nullable().optional(),payment_intent:intentReference,
  invoice:z.union([z.string(),z.object({id:text,hosted_invoice_url:text})]).nullable().optional()});
const intent=z.object({id:z.string().min(1),object:z.literal('payment_intent'),metadata,amount:z.number().finite().nullable().optional(),currency:text,
  last_payment_error:z.object({message:text}).nullable().optional()});
const identity=z.object({object:z.string(),id:z.string().min(1),payment_intent:intentReference});
export const stripeWebhookDecoders:WebhookDecoders={
  session(value){const result=session.safeParse(value);return result.success?result.data:null;},
  intent(value){const result=intent.safeParse(value);return result.success?result.data:null;},
  identifiers(value){
    const result=identity.safeParse(value);
    if(!result.success)return {stripeSessionId:null,stripePaymentIntentId:null};
    const row=result.data,payment=row.payment_intent;
    return {stripeSessionId:row.object==='checkout.session'?row.id:null,
      stripePaymentIntentId:typeof payment==='string'?payment:payment?.id??(row.object==='payment_intent'?row.id:null)};
  },
};
export const verifiedEventSchema=z.object({id:z.string().min(1),type:z.string().min(1),created:z.number().int().positive().max(4102444800).optional(),data:z.object({object:z.unknown()})});
