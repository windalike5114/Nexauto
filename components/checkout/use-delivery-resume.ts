'use client';
import {useEffect,useState} from 'react';
import {requestCheckoutResume} from '@/src/interface/checkout';
import {invalidateCheckoutRequest,readCheckoutResumeRequest,clearCheckoutResumeRequest} from '@/src/interface/cart';
import type {CheckoutResumeDetails} from '@/src/domain/checkout';

export function useDeliveryResume(account:{userId:string;email:string;ready:boolean},reset:(email:string)=>void,restore:(draft:CheckoutResumeDetails)=>void){
  const [ready,setReady]=useState(false),[error,setError]=useState(''),[blocked,setBlocked]=useState(false);
  const [hasSavedPayment,setHasSavedPayment]=useState(false);
  useEffect(()=>{
    let active=true;
    reset(account.email);setReady(false);setError('');setBlocked(false);setHasSavedPayment(false);
    if(!account.ready)return()=>{active=false;};
    void requestCheckoutResume(readCheckoutResumeRequest()).then(result=>{
      if(!active)return;
      if(result.ok&&result.value){restore(result.value);setHasSavedPayment(true);if(!result.value.canReuse)invalidateCheckoutRequest();}
      if(result.ok&&!result.value){invalidateCheckoutRequest();clearCheckoutResumeRequest();}
      if(!result.ok){setError(result.error.message);setBlocked(result.error.blocked);}
      setReady(true);
    });
    return()=>{active=false;};
  },[account.userId,account.email,account.ready,reset,restore]);
  return {ready,error,blocked,hasSavedPayment};
}
