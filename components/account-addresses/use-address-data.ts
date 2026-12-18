'use client';
import { useCallback,useEffect,useRef,useState } from 'react';
import { readAccountAddresses,readSavedAddresses,importAccountAddresses,markAddressMigrationComplete,type AccountAddress,type LegacyAddress } from '@/src/interface/addresses';

export function useAddressData(email:string,userId:string) {
  const [addresses,setAddresses]=useState<AccountAddress[]>([]),[legacy,setLegacy]=useState<LegacyAddress[]>([]);
  const [isComplete,setComplete]=useState(false),[isLoading,setLoading]=useState(true),[message,setMessage]=useState('');
  const epoch=useRef(0);
  const invalidate=useCallback(()=>{epoch.current++;},[]);
  const importSaved=useCallback(async(rows:LegacyAddress[])=>{
    const current=epoch.current;
    const result=await importAccountAddresses(rows,{userId});
    if(current!==epoch.current)return false;
    if(result.ok){setAddresses(result.value.addresses);markAddressMigrationComplete(email);setComplete(true);
      setMessage(`Imported ${result.value.imported} address${result.value.imported===1?'':'es'}; skipped ${result.value.skipped}.`);}
    else setMessage(result.error.message);
    return result.ok;
  },[email,userId]);
  const refresh=useCallback(async()=>{
    const current=++epoch.current;setLoading(true);setMessage('');
    const result=await readAccountAddresses({userId});
    if(current!==epoch.current)return;
    if(result.ok){setAddresses(result.value.addresses);const saved=readSavedAddresses(email);setLegacy(saved.addresses);setComplete(saved.isComplete);
      if(!result.value.addresses.length&&saved.addresses.length&&!saved.isComplete)await importSaved(saved.addresses);}
    else setMessage(result.error.message);
    if(current===epoch.current)setLoading(false);
  },[email,userId,importSaved]);
  useEffect(()=>{void refresh();return invalidate;},[refresh,invalidate]);
  return {userId,addresses,setAddresses,legacy,isComplete,isLoading,message,setMessage,refresh,importSaved:()=>importSaved(legacy)};
}
