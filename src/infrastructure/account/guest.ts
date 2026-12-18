import {z} from 'zod';
import type {SupabaseClient} from '@supabase/supabase-js';
import {normalizeClaimEmail,type GuestAccountRepository} from '../../domain/account';
import {isVehicleCatalogApplicationId} from '@/lib/domain/shared';

const profileRow=z.object({id:z.string().uuid(),auth_user_id:z.string().uuid().nullable(),email:z.string().email(),name:z.string().nullable()});
export function makeGuestAccountRepository(database:()=>SupabaseClient):GuestAccountRepository {
  return {
    async profile(email,name){
      const {data,error}=await database().from('customer_profiles').upsert({email:normalizeClaimEmail(email),name,updated_at:new Date().toISOString()},{onConflict:'email'})
        .select('id,auth_user_id,email,name').single();
      if(error)throw error;
      const row=profileRow.parse(data);
      return {id:row.id,authUserId:row.auth_user_id,email:row.email,name:row.name};
    },
    async vehicle(profile,vehicle){
      if(!isVehicleCatalogApplicationId(vehicle.applicationId))return;
      const {error}=await database().from('customer_vehicles').upsert({customer_profile_id:profile.id,auth_user_id:profile.authUserId,
        email:normalizeClaimEmail(profile.email),vehicle_catalog_application_id:vehicle.applicationId,make_snapshot:vehicle.make,
        model_snapshot:vehicle.model,year:vehicle.year,source:'checkout',last_used_at:new Date().toISOString()},
      {onConflict:'email,vehicle_catalog_application_id,year'});
      if(error)throw error;
    },
    async hasOrders(email){
      const {data,error}=await database().from('orders').select('id').eq('email',normalizeClaimEmail(email)).in('status',['paid','refunded']).limit(1);
      if(error)throw error;
      return z.array(z.object({id:z.string().uuid()})).parse(data??[]).length>0;
    },
  };
}
