'use client';
import { useState } from 'react';
import type { AccountAddress } from '@/src/interface/addresses';
import type { useAddressData } from './use-address-data';
import { performAddressSave,performAddressDelete,performAddressDefault } from './mutations';

export function useAddressActions(data:ReturnType<typeof useAddressData>) {
  const [editing,setEditing]=useState<AccountAddress|null>(null),[isFormOpen,setFormOpen]=useState(false),[isSaving,setSaving]=useState(false);
  function close(){setFormOpen(false);setEditing(null);}
  async function run(operation:()=>Promise<void>){
    if(isSaving)return;
    setSaving(true);data.setMessage('');
    try{await operation();}finally{setSaving(false);}
  }
  const save=(form:HTMLFormElement)=>run(async()=>{if(await performAddressSave(data,editing,form))close();});
  return {editing,isFormOpen,isSaving,save,remove:(id:string)=>run(()=>performAddressDelete(data,id)),setDefault:(id:string)=>run(()=>performAddressDefault(data,id)),
    add:()=>{setEditing(null);setFormOpen(value=>!value);},edit:(address:AccountAddress)=>{setEditing(address);setFormOpen(true);},close};
}
