import {currentDraft,draftCartReferences,type DraftFollowupRepository,type DraftReminderCandidate,type DraftReminderDelivery,type DraftFollowupError} from '../../domain/checkout-draft-followup';
import type {CartItem} from '../../domain/storefront';
import type {Result} from '../../domain/result';
type Dependencies={repository:DraftFollowupRepository;readCart(items:CartItem[]):Promise<CartItem[]>;send(delivery:DraftReminderDelivery):Promise<void>;now():number};
type Counts={sent:number;skipped:number;failed:number;eligible:number};
async function cart(deps:Dependencies,candidate:DraftReminderCandidate){
  if(!currentDraft(candidate,deps.now()))return null;
  const refs=draftCartReferences(candidate.progress.items);
  return refs?deps.readCart(refs):null;
}
async function deliver(deps:Dependencies,candidate:DraftReminderCandidate,inspect:boolean):Promise<keyof Counts>{
  const items=await cart(deps,candidate);
  if(!items||!items.length||!await deps.repository.active(candidate))return 'skipped';
  if(inspect)return 'eligible';
  const claimed=await deps.repository.claim(candidate);
  if(!claimed)return 'skipped';
  const returnUrl=await deps.repository.createLink(candidate);
  if(!await deps.repository.active(candidate))return 'skipped';
  await deps.send({...claimed,draftId:candidate.draftId,stage:candidate.stage,items,returnUrl});
  await deps.repository.markSent(candidate);
  return 'sent';
}
export function makeDraftFollowup(deps:Dependencies){
  return async(inspect:boolean):Promise<Result<Counts,DraftFollowupError>>=>{
    try{
      const candidates=await deps.repository.candidates(),counts:Counts={sent:0,skipped:0,failed:0,eligible:0};
      for(const candidate of candidates){try{counts[await deliver(deps,candidate,inspect)]++;}catch{counts.failed++;}}
      return {ok:true,value:counts};
    }catch{return {ok:false,error:{code:'DRAFT_FOLLOWUP_UNAVAILABLE'}};}
  };
}
export function makeReadDraftReturn(deps:Pick<Dependencies,'repository'|'readCart'>){
  return async(hash:string)=>{
    try{
      const saved=await deps.repository.find(hash);
      const refs=saved?draftCartReferences(saved.progress.items):null;
      const items=refs?await deps.readCart(refs):[];
      return {ok:true,value:saved&&items.length?{...saved,items}:null} satisfies Result<unknown,DraftFollowupError>;
    }catch{return {ok:false,error:{code:'DRAFT_FOLLOWUP_UNAVAILABLE'}} satisfies Result<never,DraftFollowupError>;}
  };
}
