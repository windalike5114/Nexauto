import { Edit3,Star,Trash2 } from 'lucide-react';
import { formatAccountAddress,type AccountAddress } from '@/src/interface/addresses';
import type { useAddressActions } from './use-address-actions';

export function AddressList({addresses,actions}:{addresses:AccountAddress[];actions:ReturnType<typeof useAddressActions>}) {
  if(!addresses.length)return <div className="rounded-lg border border-black/10 bg-zinc-50 p-6 text-center text-sm font-bold text-steel">No saved addresses yet.</div>;
  return <div className="grid gap-3">{addresses.map(address=><article key={address.id} className="rounded-lg border border-black/10 bg-zinc-50 p-4">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <div className="flex flex-wrap items-center gap-2"><p className="font-black">{address.label??'Shipping'}</p>
          {address.isDefaultShipping?<span className="rounded bg-red-50 px-2 py-1 text-xs font-black text-signal">Default</span>:null}
        </div>
        <p className="mt-1 text-sm font-bold text-steel">{address.recipientName}</p><p className="mt-1 text-sm font-bold text-steel">{formatAccountAddress(address)}</p>
        {address.phone?<p className="mt-1 text-xs font-bold text-steel">{address.phone}</p>:null}
      </div>
      <AddressButtons address={address} actions={actions}/>
    </div>
  </article>)}</div>;
}

function AddressButtons({address,actions}:{address:AccountAddress;actions:ReturnType<typeof useAddressActions>}) {
  const style='inline-flex h-10 items-center gap-2 rounded border border-black/10 bg-white px-3 text-sm font-black text-ink hover:border-ink disabled:text-steel';
  return <div className="flex flex-wrap gap-2">
    {!address.isDefaultShipping?<button type="button" onClick={()=>void actions.setDefault(address.id)} disabled={actions.isSaving} className={style}><Star className="h-4 w-4"/>Set default</button>:null}
    <button type="button" onClick={()=>actions.edit(address)} disabled={actions.isSaving} className={style}><Edit3 className="h-4 w-4"/>Edit</button>
    <button type="button" onClick={()=>void actions.remove(address.id)} disabled={actions.isSaving} className={style}><Trash2 className="h-4 w-4"/>Delete</button>
  </div>;
}
