import {z} from 'zod';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {CheckoutResumeRepository,CheckoutResumeDetails} from '../../domain/checkout';

const row = z.object({created_at:z.string().datetime({offset:true}),payment_json:z.string(),
  orders:z.object({status:z.string(),inventory_state:z.string()})});
export function makeCheckoutResumeRepository(database:()=>SupabaseClient,decode:(json:string)=>CheckoutResumeDetails):CheckoutResumeRepository {
  return {async read(subjectHash,requestKey) {
    const {data,error} = await database().from('checkout_attempts')
      .select('created_at,payment_json,orders!inner(status,inventory_state)')
      .eq('subject_hash',subjectHash).eq('request_key',requestKey).maybeSingle();
    if (error) throw new Error('Checkout resume unavailable');
    if (!data) return null;
    const stored = row.parse(data);
    return {createdAt:Date.parse(stored.created_at),status:stored.orders.status,inventoryState:stored.orders.inventory_state,
      details:decode(stored.payment_json)};
  }};
}
