'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {decodeSavedCoupon,readCartStorage,writeCartStorage,validateCartCoupon,invalidateCheckoutRequest,type CouponReply} from '@/src/interface/cart';
import {trackSiteEvent} from '@/src/interface/site-analytics';
type CouponState=CouponReply&{error:string;draft:string;pending:boolean};
const empty:CouponState={code:'',discount:0,label:'',error:'',draft:'',pending:false};
export function useCartCoupon(amount:number,active:boolean){
  const [state,setState]=useState(empty),[ready,setReady]=useState(false),sequence=useRef(0);
  const clear=useCallback(()=>{sequence.current++;setState(empty);writeCartStorage('nexauto-coupon',null);invalidateCheckoutRequest();},[]);
  const apply=useCallback(async(code:string,changed=true)=>{
    const revision=++sequence.current;if(changed)invalidateCheckoutRequest();
    if(!code.trim()){clear();return false;}
    setState(current=>({...current,pending:true,error:''}));
    try{
      const result=await validateCartCoupon(code.trim(),amount);
      if(revision!==sequence.current)return false;
      setState({...result,draft:result.code,pending:false,error:''});
      writeCartStorage('nexauto-coupon',JSON.stringify({couponCode:result.code}));
      if(changed)trackSiteEvent('coupon_applied');
      return true;
    }catch(error){
      if(revision!==sequence.current)return false;
      setState({...empty,draft:code,error:error instanceof Error?error.message:'Coupon code is not valid.'});
      writeCartStorage('nexauto-coupon',null);
      if(changed)trackSiteEvent('coupon_failed');
      return false;
    }
  },[amount,clear]);
  useEffect(()=>{setState(current=>({...current,draft:decodeSavedCoupon(readCartStorage('nexauto-coupon'))}));setReady(true);},[]);
  useEffect(()=>{
    const tracker=sequence;
    if(!active||!ready||amount<=0)return;
    const code=decodeSavedCoupon(readCartStorage('nexauto-coupon'));
    if(code)void apply(code,false);
    return()=>{tracker.current++;};
  },[active,amount,ready,apply]);
  const draft=(value:string)=>{sequence.current++;invalidateCheckoutRequest();
    writeCartStorage('nexauto-coupon',null);
    setState(current=>value.trim()===current.code?{...current,draft:value,pending:false}:{...empty,draft:value});};
  return {...state,setDraft:draft,apply:()=>apply(state.draft),clear};
}
