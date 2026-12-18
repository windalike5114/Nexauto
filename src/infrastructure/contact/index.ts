import type {SupabaseClient} from '@supabase/supabase-js';
import type {ContactEnquiry,ContactRepository} from '../../domain/contact';
export function makeContactRepository(database:()=>SupabaseClient,send:(input:ContactEnquiry)=>Promise<void>):ContactRepository{
  return {send,async save(input){
    const {error}=await database().from('contact_enquiries').insert({name:input.name,email:input.email,
      part_or_sku:input.partOrSku||null,message:input.message,source_page:input.sourcePage,source_url:input.sourceUrl,
      product_name:input.productName||null,product_sku:input.productSku||null,status:'new'});
    if(error)throw error;
  }};
}
