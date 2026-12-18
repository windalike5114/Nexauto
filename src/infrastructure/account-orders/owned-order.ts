import type {SupabaseClient} from '@supabase/supabase-js';
import {normalizeClaimEmail,type AccountOwner} from '../../domain/account';
import {orderRow} from './rows';

const columns='id,order_number,created_at,customer_profile_id,email,status,subtotal,currency,items_snapshot,shipping_address,stripe_session_id,stripe_payment_intent_id';
export async function findOwnedOrder(database:SupabaseClient,id:string,owner:AccountOwner){
  const owned=await database.from('orders').select(columns).eq('id',id).eq('customer_profile_id',owner.profile.id).maybeSingle();
  if(owned.error)throw owned.error;
  if(owned.data){
    const row=orderRow.parse(owned.data);
    if(row.id!==id||row.customer_profile_id!==owner.profile.id)throw new Error('Invalid order ownership.');
    return row;
  }
  const email=normalizeClaimEmail(owner.user.email);
  const legacy=await database.from('orders').select(columns).eq('id',id).is('customer_profile_id',null)
    .eq('email',email).in('status',['paid','refunded']).maybeSingle();
  if(legacy.error)throw legacy.error;
  if(!legacy.data)return null;
  const row=orderRow.parse(legacy.data);
  if(row.id!==id||row.customer_profile_id!==null||normalizeClaimEmail(row.email??'')!==email||!['paid','refunded'].includes(row.status)){
    throw new Error('Invalid legacy order ownership.');
  }
  return row;
}
