'use client';
import {useCallback,useState} from 'react';
import {invalidateCheckoutRequest,clearCheckoutResumeRequest} from '@/src/interface/cart';
import {welcomeCouponDiscountMinor} from '@/lib/domain/pricing';
import {fromMinorUnits,toMinorUnits} from '@/lib/domain/shared';
import {useRewardIdentityChanges,useRewardQuery} from './use-reward-sync';
type Reward={email:string;userId:string;status:'guest'|'available'|'applied'|'used'|'unavailable';ready:boolean};
const empty:Reward={email:'',userId:'',status:'guest',ready:false};
export function useCartReward({subtotalAfterBundle,blocked,active}:{subtotalAfterBundle:number;blocked:boolean;active:boolean}){
  const [state,setState]=useState(empty);
  const reset=useCallback(()=>{invalidateCheckoutRequest();clearCheckoutResumeRequest();setState(empty);},[]);
  const revision=useRewardIdentityChanges(reset);
  useRewardQuery(active,revision,result=>{
    if(!result.ok){setState(previous=>previous.ready?previous:{...empty,ready:true});return;}
    const reward=result.value;
    setState(previous=>reward.userId?{email:reward.email??'',userId:reward.userId,ready:true,
      status:reward.status!=='available'?reward.status:previous.userId===reward.userId&&previous.status==='applied'?'applied':'available'}:{...empty,ready:true});
  });
  const remove=useCallback(()=>{invalidateCheckoutRequest();setState(current=>current.status==='applied'?{...current,status:'available'}:current);},[]);
  const apply=()=>{if(blocked||state.status!=='available')return;
    invalidateCheckoutRequest();setState(current=>({...current,status:'applied'}));
    window.dispatchEvent(new CustomEvent('nexauto:analytics',{detail:{event:'reward_applied'}}));};
  return {...state,status:blocked?'unavailable':state.status,blocked,discount:!blocked&&state.status==='applied'?fromMinorUnits(welcomeCouponDiscountMinor(toMinorUnits(subtotalAfterBundle))):0,apply,remove};
}
