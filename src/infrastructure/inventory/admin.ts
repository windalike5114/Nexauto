import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
const units=z.array(z.object({unit_key:z.string(),label:z.string(),on_hand:z.number().int(),reserved:z.number().int(),revision:z.number().int(),enabled:z.boolean()})).max(1000);
const reviews=z.array(z.object({order_id:z.string().uuid(),reason:z.string(),created_at:z.string(),resolution:z.string().nullable()})).max(100);
export function makeInventoryAdminReader(database:()=>SupabaseClient){
  return async()=>{
    const [stock,queue]=await Promise.all([database().from('inventory_units').select('unit_key,label,on_hand,reserved,revision,enabled').not('unit_key','like','warehouse:connector:%').order('unit_key').limit(1000),
      database().from('inventory_payment_reviews').select('order_id,reason,created_at,resolution').is('resolution',null).order('created_at').limit(100)]);
    if(stock.error||queue.error)throw new Error('Inventory unavailable');
    return {units:units.parse(stock.data),reviews:reviews.parse(queue.data)};
  };
}
