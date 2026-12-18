'use client';
import { useEffect,useState } from 'react';
import { beginLookup,lookupView,type LookupState } from './lifecycle';
import { vehicleLookupClient } from './requests';
export function useVehicleLookup<T>(key:string,read:(key:string)=>Promise<T>){
  const [state,setState]=useState<LookupState<T>>({key:'',value:null,pending:false,error:'',retryAt:0});
  const [attempt,setAttempt]=useState(0),[tick,setTick]=useState(0);
  useEffect(()=>beginLookup(key,read,setState),[key,read,attempt]);
  const view=lookupView(key,state),canRetry=Date.now()>=view.retryAt;
  useEffect(()=>{
    if(!view.error||canRetry)return;
    const timer=setTimeout(()=>setTick(value=>value+1),Math.max(1,view.retryAt-Date.now()));
    return ()=>clearTimeout(timer);
  },[view.error,view.retryAt,canRetry,tick]);
  return {...view,canRetry,retry(){if(view.error&&canRetry){vehicleLookupClient.forget(key);setAttempt(value=>value+1);}}};
}
