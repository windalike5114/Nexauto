'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {requestWelcomeReward} from '@/src/interface/account';
import {authStorageChanged} from '@/src/domain/auth';

export function useRewardIdentityChanges(reset:()=>void){
  const [revision,setRevision]=useState(0);
  const identity=useRef(0);
  const currentIdentity=useCallback(()=>identity.current,[]);
  useEffect(()=>{
    const changed=()=>{identity.current++;reset();setRevision(value=>value+1);};
    const storage=(event:StorageEvent)=>{if(authStorageChanged(event.key))changed();};
    window.addEventListener('nexauto:auth-changed',changed);
    window.addEventListener('storage',storage);
    return()=>{window.removeEventListener('nexauto:auth-changed',changed);window.removeEventListener('storage',storage);};
  },[reset]);
  return {revision,currentIdentity};
}

export function useRewardQuery(active:boolean,{revision,currentIdentity}:ReturnType<typeof useRewardIdentityChanges>,receive:(result:Awaited<ReturnType<typeof requestWelcomeReward>>)=>void){
  const recipient=useRef(receive);
  useEffect(()=>{recipient.current=receive;},[receive]);
  useEffect(()=>{
    if(!active)return;
    let mounted=true,pending=false;
    const refresh=async()=>{
      if(!mounted||pending)return;
      pending=true;
      const identity=currentIdentity();
      const result=await requestWelcomeReward();
      pending=false;
      if(mounted&&identity===currentIdentity())recipient.current(result);
    };
    void refresh();
    window.addEventListener('focus',refresh);
    return()=>{mounted=false;window.removeEventListener('focus',refresh);};
  },[active,revision,currentIdentity]);
}
