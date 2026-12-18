import {z} from 'zod';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {CustomerOrderDocumentRepository} from '../../domain/account-orders';
import {findOwnedOrder} from './owned-order';
const snapshot=z.object({stripe:z.object({invoice_id:z.string().regex(/^in_[a-zA-Z0-9]+$/)})});
export function makeCustomerOrderDocumentRepository(database:()=>SupabaseClient):CustomerOrderDocumentRepository{
  return {async findPayment(id,owner){
    const order=await findOwnedOrder(database(),id,owner);
    if(!order)return null;
    const invoice=snapshot.safeParse(order.items_snapshot);
    return {orderId:order.id,paymentStatus:order.status,email:order.email,totalMinor:Math.round(order.subtotal*100),
      currency:order.currency.toLowerCase(),sessionId:order.stripe_session_id,paymentIntentId:order.stripe_payment_intent_id,
      invoiceId:invoice.success?invoice.data.stripe.invoice_id:null};
  }};
}
