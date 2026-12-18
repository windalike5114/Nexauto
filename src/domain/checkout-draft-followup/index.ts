import type {CheckoutProgress,CheckoutProgressItem} from '../checkout-progress';
import type {CartItem} from '../storefront';
export type DraftReminderStage='30m'|'24h';
export type DraftReminderCandidate={draftId:string;revision:number;stage:DraftReminderStage;progress:CheckoutProgress};
export type DraftReminderClaim={email:string;unsubscribeToken:string};
export type DraftReminderDelivery=DraftReminderClaim&{draftId:string;stage:DraftReminderStage;items:CartItem[];returnUrl:string};
export type DraftReturn={draftId:string;progress:CheckoutProgress;items:CartItem[]};
export type DraftFollowupError={code:'DRAFT_FOLLOWUP_UNAVAILABLE'};
export function draftFollowupMode(config:{production:boolean;globalEnabled:boolean;globalSendEnabled:boolean;enabled:boolean;sendEnabled:boolean},inspect:boolean){
  const enabled=config.production&&config.globalEnabled&&config.enabled;
  return {enabled,sendEnabled:enabled&&config.globalSendEnabled&&config.sendEnabled&&!inspect};
}
export interface DraftFollowupRepository {
  candidates():Promise<DraftReminderCandidate[]>;
  claim(candidate:DraftReminderCandidate):Promise<DraftReminderClaim|null>;
  active(candidate:DraftReminderCandidate):Promise<boolean>;
  createLink(candidate:DraftReminderCandidate):Promise<string>;
  markSent(candidate:DraftReminderCandidate):Promise<void>;
  find(tokenHash:string):Promise<Omit<DraftReturn,'items'>|null>;
  resume(tokenHash:string,subject:string,revision:number):Promise<boolean>;
  unsubscribe(token:string):Promise<void>;
}
export function draftCartReferences(items:CheckoutProgressItem[]):CartItem[]|null {
  if(!items.length||items.some(item=>!item.reference))return null;
  return items.flatMap((item):CartItem[]=>{
    const ref=item.reference;
    return ref?[{productId:ref.productId,variantId:ref.variantId,category:ref.category,lineId:ref.lineId,
      sku:item.sku,name:item.name,qty:item.qty,price:0,attributes:ref.vehicleSelection?{vehicle_selection:ref.vehicleSelection}:{}}]:[];
  });
}
const MINUTE = 60_000;

export function currentDraft(candidate: DraftReminderCandidate, now: number) {
  const inactive = now - Date.parse(candidate.progress.updatedAt);
  const [start, end] = candidate.stage === '30m' ? [30, 60] : [24 * 60, 25 * 60];
  return !candidate.progress.orderId && Date.parse(candidate.progress.expiresAt) > now
    && inactive >= start * MINUTE && inactive < end * MINUTE;
}
