import 'server-only';
import {makeDraftFollowup,makeReadDraftReturn} from '../../../application/checkout-draft-followup';
import {makeDraftFollowupRepository,draftReturnHash} from '../../checkout-draft-followup';
import {draftReminderMessage,makeDraftReturnEntry,makeDraftResumePost} from '../../../interface/checkout-draft-followup';
import {serviceDatabase} from '../database';
import {emailPresentation,getSiteUrl} from '../mail-config';
import {sendEmail} from '../mail';
import {createSupabaseCheckoutProductRepository} from '@/lib/infrastructure/supabase';
import {productReader,bulbReader,wiperReader} from '../storefront-read';
import {resolveCommercialCart} from '@/lib/queries/commercial-cart';
import type {CartItem} from '../../../domain/storefront';
import {quotaHash,quotaSecret,quotaSession} from '../../quota';
import {createSessionClient} from '../session-server';
import {hasProjectSessionCookie} from '../../../interface/auth';
import {validateCatalogueSelections} from '@/lib/application/checkout';
import {checkoutSelections} from '../checkout-selection';
import {draftFollowupMode} from '../../../domain/checkout-draft-followup';
import {ProductUnavailableError} from '@/lib/domain/checkout';

export const draftFollowupRepository=makeDraftFollowupRepository(serviceDatabase,getSiteUrl());
async function readCart(items:CartItem[]){
  const repository=createSupabaseCheckoutProductRepository({database:serviceDatabase,products:productReader,bulbs:bulbReader,wipers:wiperReader,
    commercial:resolveCommercialCart,allowTestProduct:false});
  let current:CartItem[];
  try{current=await repository.loadTrustedCartItems(items);}catch(error){if(error instanceof ProductUnavailableError)return [];throw error;}
  if(current.some((item,index)=>item.sku!==items[index]?.sku))return [];
  const restored=current.map((item,index)=>({...item,attributes:{...item.attributes,
    ...(typeof items[index]?.attributes.vehicle_selection==='string'?{vehicle_selection:items[index].attributes.vehicle_selection}:{})}}));
  const selected=await validateCatalogueSelections(restored,checkoutSelections);
  if(!selected.ok)return [];
  return restored.map((item,index)=>({...item,attributes:{...item.attributes,...selected.value.get(index)?.attributes}}));
}
const dependencies={repository:draftFollowupRepository,readCart,now:Date.now,
  send:async(delivery:Parameters<typeof draftReminderMessage>[0])=>{await sendEmail(draftReminderMessage(delivery,emailPresentation()));}};
const run=makeDraftFollowup(dependencies),read=makeReadDraftReturn(dependencies);
export const readDraftReturn=(token:string)=>read(draftReturnHash(token));
export async function draftFollowupRun(request:Request){
  const {enabled,sendEnabled}=draftFollowupMode({production:process.env.VERCEL_ENV==='production',
    globalEnabled:process.env.CHECKOUT_FOLLOWUP_ENABLED==='true',globalSendEnabled:process.env.CHECKOUT_FOLLOWUP_SEND_ENABLED==='true',
    enabled:process.env.CHECKOUT_DRAFT_FOLLOWUP_ENABLED==='true',sendEnabled:process.env.CHECKOUT_DRAFT_FOLLOWUP_SEND_ENABLED==='true'},
    new URL(request.url).searchParams.get('inspect')==='1');
  if(!enabled)return {enabled,sendEnabled,sent:0,skipped:0,failed:0,eligible:0};
  const result=await run(!sendEnabled);
  return result.ok?{enabled,sendEnabled,...result.value}:{enabled,sendEnabled,sent:0,skipped:0,failed:1,eligible:0};
}
async function identity(request:Request){
  const client=await createSessionClient(),{data:{user},error}=await client.auth.getUser();
  if(error&&hasProjectSessionCookie(request.headers.get('cookie'),process.env.NEXT_PUBLIC_SUPABASE_URL??''))throw Error('Authentication unavailable');
  const secret=quotaSecret(),session=await quotaSession(request,secret);
  return {subject:session.setCookie?null:await quotaHash(secret,'checkout-subject',user?`user:${user.id}`:`guest:${session.id}`),
    email:user?.email??null,cookie:session.setCookie};
}
export const draftReturnGET=makeDraftReturnEntry(process.env.NODE_ENV==='production');
export const draftResumePOST=makeDraftResumePost({identity,read:readDraftReturn,
  resume:(token,subject,revision)=>draftFollowupRepository.resume(draftReturnHash(token),subject,revision)});
