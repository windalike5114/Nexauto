'use server';
import { revalidatePath,revalidateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireAdminAccess } from '@/src/infrastructure/di/admin-access';
import { inventoryManagement } from '@/src/infrastructure/di/inventory-admin';
import type { Result } from '@/src/domain/result';
import type { InventoryError } from '@/src/domain/inventory';
import { parseInventoryAdjustmentForm,parseInventoryReturnForm,parseInventoryOfferForm } from '@/src/interface/inventory';
function refresh(){revalidateTag('storefront-catalogue');revalidatePath('/admin/inventory');revalidatePath('/shop');}
async function run(operation:()=>Promise<Result<void,InventoryError>>){
  await requireAdminAccess();
  let code='';
  try{const result=await operation();if(!result.ok)code=result.error.code;}catch{code='INVENTORY_INVALID';}
  if(code)redirect(`/admin/inventory?notice=${code==='INVENTORY_STALE'?'stale':code==='INVENTORY_BELOW_RESERVED'?'reserved':code==='INVENTORY_UNAVAILABLE'?'unavailable':'invalid'}`);
  refresh();redirect('/admin/inventory?notice=saved');
}
export async function adjustStockAction(form:FormData){await run(()=>inventoryManagement.adjust(parseInventoryAdjustmentForm(form)));}
export async function receiveReturnAction(form:FormData){await run(()=>inventoryManagement.receive(parseInventoryReturnForm(form)));}
export async function fulfilReviewAction(form:FormData){await run(()=>inventoryManagement.fulfil(z.string().uuid().parse(form.get('orderId'))));}
export async function configureWiperStockAction(form:FormData){await run(()=>inventoryManagement.configure(parseInventoryOfferForm(form)));}
