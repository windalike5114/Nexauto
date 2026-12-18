import {z} from 'zod';
import type {SupabaseClient} from '@supabase/supabase-js';
import {normalizeClaimEmail,type AccountProfileRepository} from '../../domain/account';

const profile=z.object({id:z.string().uuid(),auth_user_id:z.string().uuid().nullable(),email:z.string().email(),name:z.string().nullable()});
export function makeAccountProfileRepository(database:()=>SupabaseClient):AccountProfileRepository {
  return {async upsert(user){
    if(!user.email||!user.emailVerified)throw new Error('Verified email is required.');
    const {data,error}=await database().from('customer_profiles').upsert({auth_user_id:user.id,
      email:normalizeClaimEmail(user.email),name:user.name,updated_at:new Date().toISOString()}, {onConflict:'email'})
      .select('id,auth_user_id,email,name').single();
    if(error)throw error;
    const row=profile.parse(data);
    return {id:row.id,authUserId:row.auth_user_id,email:row.email,name:row.name};
  }};
}
