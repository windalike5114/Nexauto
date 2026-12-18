import type {SupabaseClient} from '@supabase/supabase-js';
import {z} from 'zod';
import type {EmailEventRepository,EmailEventPatch} from '../../domain/mail';
const eventSchema=z.object({id:z.string().min(1)});

export function makeEmailEventRepository(database:()=>SupabaseClient):EmailEventRepository{
  return {
    async create(input){
      const {data,error}=await database().from('email_events').insert({type:input.type,recipient:input.recipient,
        subject:input.subject,status:input.status,order_id:input.orderId??null,customer_id:input.customerId??null}).select('id').single();
      if(error)throw error;
      return eventSchema.parse(data).id;
    },
    update:(id,patch)=>writeEvent(database,'id',id,patch),
    updateByProviderId:(id,patch)=>writeEvent(database,'resend_email_id',id,patch),
  };
}

async function writeEvent(database:()=>SupabaseClient,key:'id'|'resend_email_id',id:string,patch:EmailEventPatch){
  const {error}=await database().from('email_events').update({status:patch.status,resend_email_id:patch.resendEmailId,
    error_code:patch.errorCode,sent_at:patch.sentAt,updated_at:new Date().toISOString()}).eq(key,id);
  if(error)throw error;
}
