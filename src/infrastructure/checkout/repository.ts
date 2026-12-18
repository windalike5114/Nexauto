import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AttemptIdentity, CheckoutAttemptRepository, CheckoutDraft, CheckoutPayment } from '../../domain/checkout';
const attemptRow=z.object({order_id:z.string().uuid(),order_number:z.string().nullable(),payment_json:z.string().min(2),created_at:z.string().datetime({offset:true}),session_id:z.string().nullable(),checkout_url:z.string().url().nullable()});
function identityArgs(identity:AttemptIdentity){return {p_subject_hash:identity.subjectHash,p_request_key:identity.requestKey,p_request_hash:identity.requestHash};}
function mapAttempt(data:unknown){
  const r=attemptRow.parse(data);return {orderId:r.order_id,orderNumber:r.order_number,paymentJson:r.payment_json,createdAt:Date.parse(r.created_at),sessionId:r.session_id,checkoutUrl:r.checkout_url};
}
export function makeCheckoutAttemptRepository(database:()=>SupabaseClient):CheckoutAttemptRepository {
  async function rpc(name:string,args:Record<string,unknown>){
    const {data,error}=await database().rpc(name,args);
    if(error)throw new Error(['CHECKOUT_CONFLICT','CHECKOUT_RECOVERY_REQUIRED','INVENTORY_UNAVAILABLE','INVENTORY_NOT_CONFIGURED','WELCOME_COUPON_UNAVAILABLE'].find(code=>error.message===code)??'Checkout storage unavailable');
    return data;
  }
  return {
    async find(identity){const row=await rpc('find_inventory_checkout_attempt',identityArgs(identity));return row===null?null:mapAttempt(row);},
    async prepare(identity:AttemptIdentity,draft:CheckoutDraft){return mapAttempt(await rpc('prepare_checkout_attempt',{...identityArgs(identity),p_order:JSON.parse(draft.orderJson),p_items:JSON.parse(draft.itemsJson),p_vehicle:draft.vehicleJson?JSON.parse(draft.vehicleJson):null,p_payment_json:draft.paymentJson}));},
    async finish(identity:AttemptIdentity,orderId:string,payment:CheckoutPayment){await rpc('finish_inventory_checkout_attempt',{...identityArgs(identity),p_order_id:orderId,p_session_id:payment.sessionId,p_checkout_url:payment.checkoutUrl});}
  };
}
