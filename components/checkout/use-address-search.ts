'use client';
import {useEffect,useRef,useState} from 'react';
import {addressSuggestionsReply} from '@/src/interface/address-search';
import type {AddressCandidate} from '@/src/domain/address-search';
export function useAddressSearch(query:string,selected:string){
  const key=query.trim(),cache=useRef(new Map<string,AddressCandidate[]>());
  const [state,setState]=useState<{key:string;loading:boolean;rows:AddressCandidate[];error?:string}>({key:'',loading:false,rows:[]});
  useEffect(()=>{
    if(key.length<4||key===selected)return;
    const cached=cache.current.get(key.toLowerCase());
    if(cached){setState({key,loading:false,rows:cached});return;}
    const controller=new AbortController();
    const timer=window.setTimeout(async()=>{
      setState({key,loading:true,rows:[]});
      try{
        const response=await fetch(`/api/address/autocomplete?${new URLSearchParams({q:key})}`,{signal:controller.signal});
        if(!response.ok)throw new Error('Address search unavailable');
        const reply=addressSuggestionsReply.parse(await response.json());
        if(controller.signal.aborted)return;
        cache.current.set(key.toLowerCase(),reply.suggestions);setState({key,loading:false,rows:reply.suggestions});
      }catch{if(!controller.signal.aborted)setState({key,loading:false,rows:[],error:'Address search is unavailable. Try again or enter your address manually.'});}
    },450);
    return()=>{controller.abort();window.clearTimeout(timer);};
  },[key,selected]);
  const visible=state.key===key&&key.length>=4&&key!==selected;
  return {rows:visible?state.rows:[],loading:visible&&state.loading,error:visible?state.error:undefined};
}
