'use client';
import { Loader2,MapPin,Plus } from 'lucide-react';
import { formatAccountAddress } from '@/src/interface/addresses';
import { useAddressData } from './use-address-data';
import { useAddressActions } from './use-address-actions';
import { AddressForm } from './form';
import { AddressList } from './list';

export function AccountAddresses({email,userId}:{email:string;userId:string}) {
  const data=useAddressData(email,userId),actions=useAddressActions(data);
  const defaultAddress=data.addresses.find(address=>address.isDefaultShipping);
  return <section className="mt-6 rounded-lg border border-black/10 bg-white p-5 shadow-sm">
    <div className="mb-5 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded bg-zinc-100 text-signal"><MapPin className="h-5 w-5"/></span><h2 className="text-xl font-black">Addresses</h2></div>
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div><p className="text-sm font-black text-ink">Default Shipping Address</p><p className="mt-1 text-sm font-bold text-steel">{defaultAddress?formatAccountAddress(defaultAddress):'No default address'}</p></div>
      <button type="button" onClick={actions.add} className="inline-flex h-11 items-center justify-center gap-2 rounded bg-ink px-4 text-sm font-black text-white"><Plus className="h-4 w-4"/>Add Address</button>
    </div>
    {data.legacy.length&&data.addresses.length&&!data.isComplete?<div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm font-bold text-amber-900">
      <button type="button" onClick={()=>void data.importSaved()} className="h-10 rounded bg-ink px-4 text-xs font-black text-white">Import saved addresses</button>
    </div>:null}
    {data.message?<p role="status" className="mb-4 rounded bg-zinc-50 p-3 text-sm font-bold text-steel">{data.message}</p>:null}
    {actions.isFormOpen?<AddressForm address={actions.editing} isSaving={actions.isSaving} onSave={actions.save} onCancel={actions.close}/>:null}
    {data.isLoading?<div className="grid place-items-center rounded-lg border border-black/10 bg-zinc-50 p-8"><Loader2 className="h-5 w-5 animate-spin text-signal"/></div>:<AddressList addresses={data.addresses} actions={actions}/>}
  </section>;
}
