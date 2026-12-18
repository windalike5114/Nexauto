import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CatalogueReference } from '../../domain/catalogue';
const link=z.object({verification_status:z.literal('verified'),relation_type:z.literal('exact_cross_reference'),
  product_variant:z.object({sku:z.string(),active:z.literal(true),product:z.object({active:z.literal(true),visibility_status:z.literal('public')})}),
  reference:z.object({reference_scheme:z.string().max(80),reference_value:z.string().min(1).max(120),lifecycle_status:z.literal('active')})});
const sources:Record<string,string>={bendix_db:'Bendix DB',ryco:'Ryco',toyota_oe:'Toyota OE',akebono_an:'Akebono'};
export function makeCatalogueReferenceReader(database:()=>SupabaseClient){
  return async(skus:string[])=>{
    const result=new Map<string,CatalogueReference[]>(),selected=[...new Set(skus)];
    if(selected.length>500)throw new Error('Reference lookup exceeds safe bounds');
    if(!selected.length)return result;
    for(let from=0;from<10000;from+=1000){
      const {data,error}=await database().from('catalog_part_reference_products')
        .select('verification_status,relation_type,product_variant:product_variants!inner(sku,active,product:products!inner(active,visibility_status)),reference:catalog_part_references!inner(reference_scheme,reference_value,lifecycle_status)')
        .in('product_variant.sku',selected).eq('product_variant.active',true).eq('product_variant.product.active',true).eq('product_variant.product.visibility_status','public')
        .eq('verification_status','verified').eq('relation_type','exact_cross_reference').eq('reference.lifecycle_status','active').order('part_reference_id').order('product_variant_id').range(from,from+999);
      if(error)throw new Error('Catalogue references unavailable');
      const rows=z.array(link).max(1000).parse(data);
      for(const row of rows){const reference:CatalogueReference={value:row.reference.reference_value,kind:row.reference.reference_scheme==='toyota_oe'?'oe':'cross-reference',source:sources[row.reference.reference_scheme]??row.reference.reference_scheme};
        const existing=result.get(row.product_variant.sku)??[];existing.push(reference);result.set(row.product_variant.sku,existing);}
      if(rows.length<1000)return result;
    }
    throw new Error('Catalogue references exceed safe bounds');
  };
}
