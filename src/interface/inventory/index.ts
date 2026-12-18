import { z } from 'zod';
import { isBladeStockUnit, validWiperStockOffer, type InventoryRepository } from '../../domain/inventory';
export { makeInventoryHealthHandler } from './health';
export { makeInventoryMonitorHandler, inventoryMonitorMessage } from './monitor';
const reference=z.string().min(1).max(120).regex(/^[A-Za-z0-9:_-]+$/);
export const inventoryAdjustment=z.object({unitKey:z.string().min(1).max(160),onHand:z.coerce.number().int().nonnegative().max(1000000000),revision:z.coerce.number().int().nonnegative(),reference});
export const inventoryReturn=z.object({orderId:z.string().uuid(),sku:z.string().min(1).max(120),quantity:z.coerce.number().int().min(1).max(10000),restockable:z.boolean(),reference});
export const inventoryNewUnit=z.object({unitKey:z.string().refine(isBladeStockUnit),label:z.string().min(1).max(160),onHand:z.coerce.number().int().nonnegative().max(1000000000)});
export const inventoryOffer=z.object({sku:z.string().regex(/^(?:WPFP\d{4}|WPR\d{1,2})$/),components:z.array(z.object({unitKey:z.string().min(1).max(160),quantity:z.coerce.number().int().min(1).max(100)})).min(1).max(2)}).refine(validWiperStockOffer);
export function parseInventoryOfferForm(form:FormData){return inventoryOffer.parse({sku:form.get('sku'),components:[1,2,3].flatMap(index=>form.get('unit'+index)?[{unitKey:form.get('unit'+index),quantity:form.get('quantity'+index)}]:[])});}
const refund=z.object({id:z.string().min(1).max(255),object:z.literal('refund'),status:z.string().nullable(),payment_intent:z.string().min(1).max(255),currency:z.string().length(3),amount:z.number().int().positive()});
export function parseInventoryRefund(value:unknown){
  const row=refund.parse(value);
  return row.status==='succeeded'?{refundId:row.id,intentId:row.payment_intent,currency:row.currency,amountMinor:row.amount}:null;
}
export function makeInventoryRefundHandler(repository:Pick<InventoryRepository,'refund'>){return async(value:unknown)=>{const refund=parseInventoryRefund(value);if(refund)await repository.refund(refund);};}
export function parseInventoryAdjustmentForm(form:FormData){return inventoryAdjustment.parse({unitKey:form.get('unitKey'),onHand:form.get('onHand'),revision:form.get('revision'),reference:form.get('reference')});}
export function parseInventoryReturnForm(form:FormData){return inventoryReturn.parse({orderId:form.get('orderId'),sku:form.get('sku'),quantity:form.get('quantity'),restockable:form.get('restockable')==='on',reference:form.get('reference')});}
export function makeInventoryExpiryHandler(deps:{authorize:(header:string|null)=>number;expire:(limit:number)=>Promise<number>}){
  return async(request:Request)=>{
    const status=deps.authorize(request.headers.get('authorization'));
    if(status!==200)return Response.json({error:'Inventory maintenance unavailable.'},{status,headers:{'Cache-Control':'private, no-store'}});
    const url=new URL(request.url);
    if(request.method!=='GET'||[...url.searchParams].length)return Response.json({error:'Invalid maintenance request.'},{status:400});
    try{return Response.json({expired:await deps.expire(100)},{headers:{'Cache-Control':'private, no-store'}});}
    catch{return Response.json({error:'Inventory maintenance did not complete.'},{status:503});}
  };
}
