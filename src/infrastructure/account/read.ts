import {z} from 'zod';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {AccountReadRepository} from '../../domain/account';
import {mapVehicle} from './vehicle-rows';
import {readOwnedOrders} from './orders';
import {makeWelcomeCouponReader} from './welcome';
export function makeAccountReadRepository(database:()=>SupabaseClient):AccountReadRepository {
  return {
    welcomeUsed:makeWelcomeCouponReader(database),
    async vehicles(profileId){
      const {data,error}=await database().from('customer_vehicles')
        .select('id,vehicle_catalog_application_id,label,make_snapshot,model_snapshot,year,source,is_default,last_used_at')
        .eq('customer_profile_id',profileId).order('is_default',{ascending:false}).order('last_used_at',{ascending:false});
      if(error)throw error;
      return z.array(z.unknown()).parse(data??[]).map(mapVehicle);
    },
    orders:(profileId,email)=>readOwnedOrders(database(),profileId,email),
  };
}
