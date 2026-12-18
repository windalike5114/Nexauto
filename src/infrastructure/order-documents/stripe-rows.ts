import {z} from 'zod';
const reference=z.union([z.string(),z.object({id:z.string()})]).nullable();
const metadata=z.record(z.string(),z.string()).nullish().transform(value=>value??{});
export const invoiceRow=z.object({id:z.string(),currency:z.string(),amount_paid:z.number().int(),status:z.string().nullable(),
  metadata,hosted_invoice_url:z.string().nullable(),invoice_pdf:z.string().nullable()});
const chargeRow=z.object({id:z.string(),payment_intent:reference,paid:z.boolean(),receipt_url:z.string().nullable()});
export const intentRow=z.object({id:z.string(),currency:z.string(),amount_received:z.number().int(),status:z.string(),metadata,
  latest_charge:z.union([z.string(),chargeRow]).nullable()});
export const sessionRow=z.object({id:z.string(),amount_total:z.number().int().nullable(),currency:z.string().nullable(),payment_status:z.string(),metadata,
  customer_email:z.string().nullish(),customer_details:z.object({email:z.string().nullable()}).nullish(),
  invoice:z.union([z.string(),invoiceRow]).nullable(),payment_intent:z.union([z.string(),intentRow]).nullable()});
export function referenceId(value:string|{id:string}|null){return typeof value==='string'?value:value?.id??null;}
export type StripeOrderInvoice=z.infer<typeof invoiceRow>;
export type StripeOrderIntent=z.infer<typeof intentRow>;
