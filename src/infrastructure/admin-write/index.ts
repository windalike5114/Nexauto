import type {SupabaseClient} from '@supabase/supabase-js';
import {z} from 'zod';
import type {AdminWriteCommand,AdminWriteRepository,AdminWriteReceipt} from '../../domain/admin-write';
type Database=()=>SupabaseClient;
const identifier=z.object({id:z.string()});
const slugRow=z.object({slug:z.string()}).nullable();
const variantRow=z.object({product_id:z.string()});
const prices=z.array(z.object({price:z.union([z.number(),z.string()]).transform(Number).pipe(z.number().finite().nonnegative())}));
const fulfilment=z.object({id:z.string(),order_id:z.string(),connector_status:z.string()});
export function makeAdminWriteRepository(database:Database):AdminWriteRepository{
  return {write:command=>write(database,command)};
}
async function write(database:Database,command:AdminWriteCommand):Promise<AdminWriteReceipt>{
  switch(command.kind){
    case 'fulfilment':return updateFulfilment(database,command);
    case 'variant':return updateVariant(database,command);
    case 'product':return updateProduct(database,command);
    case 'wiper':await update(database,'wiper_sets',command.id,{price:command.price,active:command.active,compare_at_price:command.compareAtPrice});return {sku:command.sku};
    case 'rear':await update(database,'wiper_rear_addons',command.id,{price:command.price,active:command.active});return {};
  }
}
async function update(database:Database,table:string,id:string,patch:Record<string,unknown>){
  const {data,error}=await database().from(table).update({...patch,updated_at:new Date().toISOString()}).eq('id',id).select('id').single();
  if(error)throw error;
  if(identifier.parse(data).id!==id)throw new Error('Updated record identity mismatch');
}
async function updateFulfilment(database:Database,command:Extract<AdminWriteCommand,{kind:'fulfilment'}>){
  const {data,error}=await database().from('order_wiper_fulfillment').select('id,order_id,connector_status').eq('id',command.id).single();
  if(error)throw error;
  const existing=fulfilment.parse(data);
  if(existing.id!==command.id)throw new Error('Fulfilment identity mismatch');
  await update(database,'order_wiper_fulfillment',command.id,{connector_status:command.status,admin_note:command.adminNote});
  return {orderId:existing.order_id,previousStatus:existing.connector_status};
}
async function updateVariant(database:Database,command:Extract<AdminWriteCommand,{kind:'variant'}>){
  await update(database,'product_variants',command.id,{price:command.price,active:command.active});
  const {data,error}=await database().from('product_variants').select('product_id').eq('id',command.id).single();
  if(error)throw error;
  const productId=variantRow.parse(data).product_id;
  const {data:active,error:readError}=await database().from('product_variants').select('price').eq('product_id',productId).eq('active',true);
  if(readError)throw readError;
  const amounts=prices.parse(active??[]).map(row=>row.price);
  await update(database,'products',productId,{price:amounts.length?Math.min(...amounts):command.price});
  return {productSlug:await productSlug(database,productId)};
}
async function updateProduct(database:Database,command:Extract<AdminWriteCommand,{kind:'product'}>){
  await update(database,'products',command.id,{name:command.name,description:command.description,price:command.price,
    detail_sections:command.detailSections,video_url:command.videoUrl,active:command.active});
  const {error}=await database().from('product_variants').update({price:command.price,updated_at:new Date().toISOString()}).eq('product_id',command.id);
  if(error)throw error;
  return {productSlug:await productSlug(database,command.id)};
}
async function productSlug(database:Database,id:string){
  const {data,error}=await database().from('products').select('slug').eq('id',id).maybeSingle();
  if(error)throw error;
  return slugRow.parse(data)?.slug??null;
}
