import {z} from 'zod';
import type {SupabaseClient} from '@supabase/supabase-js';
import {normalizeClaimEmail} from '../../domain/account';

export function makeWelcomeCouponReader(database:()=>SupabaseClient) {
  return async(email:string)=>{
    const {data,error}=await database().rpc('has_welcome_coupon_disqualifying_order',{p_email:normalizeClaimEmail(email)});
    if(error)throw error;
    return z.boolean().parse(data);
  };
}
