import {z} from 'zod';
import type Stripe from 'stripe';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {CheckoutCompletionRepository} from '@/lib/domain/checkout';
import {getOrderNumberFromSnapshot} from '@/lib/order-number';

const orderRow=z.object({id:z.string().uuid(),email:z.string().nullable(),customer_name:z.string().nullable(),subtotal:z.coerce.number().finite(),status:z.string(),items_snapshot:z.unknown()});
const paymentRow=z.object({id:z.string(),status:z.string().nullable(),payment_status:z.string(),customerEmail:z.string(),customerName:z.string(),
  invoiceUrl:z.union([z.literal(''),z.string().url().refine(url=>new URL(url).protocol==='https:')]),
  amountTotal:z.number().int().nonnegative().nullable(),currency:z.string().nullable()});
export function makeCheckoutCompletionRepository(database:()=>SupabaseClient,payments:()=>Stripe,sessionClient:()=>Promise<SupabaseClient>):CheckoutCompletionRepository {
  return {
    async payment(id){
      const session=await payments().checkout.sessions.retrieve(id,{expand:['invoice']});
      const invoice=typeof session.invoice==='object'?session.invoice:null;
      const invoiceUrl=invoice&&'hosted_invoice_url' in invoice?invoice.hosted_invoice_url??'':'';
      return paymentRow.parse({id:session.id,status:session.status,payment_status:session.payment_status,customerEmail:session.customer_details?.email??session.customer_email??'',
        customerName:session.customer_details?.name??'',invoiceUrl,amountTotal:session.amount_total,currency:session.currency});
    },
    async order(id){
      const {data,error}=await database().from('orders').select('id,email,customer_name,subtotal,status,items_snapshot').eq('stripe_session_id',id).maybeSingle();
      if(error)throw error;
      if(!data)return null;
      const row=orderRow.parse(data);
      return {id:row.id,orderNumber:getOrderNumberFromSnapshot(row.items_snapshot),email:row.email,customerName:row.customer_name,subtotal:row.subtotal,status:row.status};
    },
    async signedIn(){
      const {data,error}=await(await sessionClient()).auth.getUser();
      return !error&&Boolean(data.user);
    },
  };
}
