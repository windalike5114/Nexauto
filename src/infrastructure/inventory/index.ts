import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { InventoryPayment,InventoryRepository,InventoryPaymentRepository } from '../../domain/inventory';
export {makeInventoryAdminReader} from './admin';
export { makeInventoryHealthRepository } from './health';
export { makeInventoryMonitorRepository } from './monitor';
const outcome=z.object({order_number:z.string().nullable(),inventory_state:z.enum(['committed','review','legacy'])});
export function makeInventoryRepository(database:()=>SupabaseClient):InventoryRepository{
  const rpc=async(name:string,args:Record<string,unknown>)=>{const {data,error}=await database().rpc(name,args);if(error)throw new Error(/^INVENTORY_[A-Z_]+$/.test(error.message)?error.message:'Inventory storage unavailable');return data;};
  return {
    async availability(skus){return z.record(z.string(),z.number().int().nonnegative()).parse(await rpc('inventory_availability',{p_skus:skus}));},
    async adjust(input,actor){await rpc('adjust_inventory_unit',{p_unit_key:input.unitKey,p_on_hand:input.onHand,p_revision:input.revision,p_reference:input.reference,p_actor:actor});},
    async receive(input,actor){await rpc('receive_inventory_return',{p_order_id:input.orderId,p_sku:input.sku,p_quantity:input.quantity,p_restockable:input.restockable,p_reference:input.reference,p_actor:actor});},
    async fulfil(orderId,actor){await rpc('fulfil_inventory_review',{p_order_id:orderId,p_actor:actor});},
    async create(input,actor){await rpc('create_inventory_unit',{p_unit_key:input.unitKey,p_label:input.label,p_on_hand:input.onHand,p_actor:actor});},
    async configure(input,actor){await rpc('configure_inventory_offer',{p_sku:input.sku,p_components:input.components.map(component=>({unit_key:component.unitKey,quantity:component.quantity})),p_actor:actor});},
    async expire(limit){return z.number().int().nonnegative().max(100).parse(await rpc('expire_inventory_holds',{p_limit:limit}));},
    async refund(input){await rpc('record_inventory_refund_by_intent',{p_refund_id:input.refundId,p_intent:input.intentId,p_currency:input.currency,p_amount_minor:input.amountMinor});}
  };
}
export function makeInventoryPaymentRepository(database:()=>SupabaseClient):InventoryPaymentRepository{
  return {
    async finalise(input:InventoryPayment){
      const {data,error}=await database().rpc('finalise_inventory_payment',{p_order_id:input.orderId,p_session_id:input.sessionId,p_payment_intent_id:input.intentId,p_currency:input.currency,p_amount_minor:input.amountMinor,p_patch:input.patch});
      if(error)throw new Error(error.message.startsWith('CHECKOUT_')?'CHECKOUT_INVENTORY_CONFLICT':'Inventory payment storage unavailable');
      return outcome.parse(data);
    },
    async close(input:{orderId:string;sessionId:string|null;intentId:string|null;reason:'expired'|'failed'|'cancelled'}){
      const {error}=await database().rpc('close_inventory_checkout',{p_order_id:input.orderId,p_session_id:input.sessionId,p_payment_intent_id:input.intentId,p_reason:input.reason});
      if(error)throw new Error('Inventory close unavailable');
    }
  };
}
