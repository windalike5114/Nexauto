import {createHash,randomBytes} from 'node:crypto';
import {z} from 'zod';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {DraftFollowupRepository} from '../../domain/checkout-draft-followup';
import {decodeCheckoutProgress} from '../checkout-progress';
const candidate=z.object({draft_id:z.uuid(),reminder_stage:z.enum(['30m','24h']),progress:z.unknown()});
const claim=z.object({email:z.email(),unsubscribe_token:z.uuid()});
export const draftReturnHash=(value:string)=>createHash('sha256').update(value).digest('hex');
export function makeDraftFollowupRepository(db:()=>SupabaseClient,siteUrl:string):DraftFollowupRepository {
  async function rpc(name:string,args:Record<string,unknown>={}){
    const {data,error}=await db().rpc(name,args).abortSignal(AbortSignal.timeout(4000));
    if(error)throw Error('Saved checkout unavailable');return data;
  }
  return {
    async candidates(){return z.array(candidate).parse(await rpc('checkout_draft_followup_candidates')).map(row=>({
      draftId:row.draft_id,stage:row.reminder_stage,progress:decodeCheckoutProgress(row.progress),revision:decodeCheckoutProgress(row.progress).revision}));},
    async claim(row){
      const result=z.array(claim).parse(await rpc('claim_checkout_draft_followup',{target_draft:row.draftId,target_revision:row.revision,target_stage:row.stage}))[0];
      return result?{email:result.email,unsubscribeToken:result.unsubscribe_token}:null;
    },
    async active(row){return z.boolean().parse(await rpc('checkout_draft_followup_active',{target_draft:row.draftId,target_revision:row.revision}));},
    async createLink(row){
      const token=randomBytes(32).toString('base64url');
      const {data,error}=await db().from('checkout_draft_followup_deliveries').update({return_token_hash:draftReturnHash(token),return_expires_at:row.progress.expiresAt})
        .eq('draft_id',row.draftId).eq('reminder_stage',row.stage).eq('revision',row.revision).is('sent_at',null).select('draft_id').maybeSingle();
      if(error||!data)throw Error('Saved checkout link unavailable');
      const url=new URL('/checkout/draft-return',siteUrl);url.searchParams.set('token',token);return url.href;
    },
    async markSent(row){
      const {error}=await db().from('checkout_draft_followup_deliveries').update({sent_at:new Date().toISOString()})
        .eq('draft_id',row.draftId).eq('reminder_stage',row.stage).eq('revision',row.revision);
      if(error)throw Error('Saved checkout status unavailable');
    },
    async find(hash){
      const value=await rpc('checkout_draft_return_details',{target_hash:hash});if(!value)return null;
      const row=z.object({draft_id:z.uuid(),progress:z.unknown()}).parse(value);
      return {draftId:row.draft_id,progress:decodeCheckoutProgress(row.progress)};
    },
    async resume(hash,subject,revision){return z.boolean().parse(await rpc('resume_checkout_draft',{target_hash:hash,target_subject:subject,target_revision:revision}));},
    async unsubscribe(token){
      const {error}=await db().from('checkout_draft_followup_deliveries').update({unsubscribed_at:new Date().toISOString()})
        .eq('unsubscribe_token',token).is('unsubscribed_at',null);if(error)throw Error('Unsubscribe unavailable');
    },
  };
}
