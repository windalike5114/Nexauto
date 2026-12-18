import type { AccountAddress } from '@/src/interface/addresses';
const FIELDS:Array<[keyof AccountAddress,string,boolean?]>=[['label','Address label'],['recipientName','Recipient name',true],['company','Company'],['phone','Phone'],
  ['line1','Address line 1',true],['line2','Address line 2'],['suburb','Suburb'],['city','City',true],['region','Region'],['postcode','Postcode',true]];

export function AddressForm({address,isSaving,onSave,onCancel}:{address:AccountAddress|null;isSaving:boolean;onSave:(form:HTMLFormElement)=>Promise<void>;onCancel:()=>void}) {
  return <form onSubmit={event=>{event.preventDefault();void onSave(event.currentTarget);}} key={address?.id??'new'}
    className="mb-5 grid gap-3 rounded-lg border border-black/10 bg-zinc-50 p-4 md:grid-cols-2">
    {FIELDS.map(([name,label,required])=><label key={name} className="block"><span className="text-sm font-black">{label}</span>
      <input name={name} required={required} pattern={name==='postcode'?'[0-9]{4}':undefined}
        defaultValue={typeof address?.[name]==='string'?String(address[name]):name==='label'?'Home':''}
        className="mt-2 h-11 w-full rounded border border-black/10 bg-white px-3 text-sm font-bold outline-none focus:border-ink"/>
    </label>)}
    <label className="flex h-11 items-center gap-3 rounded border border-black/10 bg-white px-3 md:col-span-2">
      <input name="isDefaultShipping" type="checkbox" defaultChecked={address?.isDefaultShipping??false} className="h-4 w-4 accent-red-600"/>
      <span className="text-sm font-black">Set as default shipping address</span>
    </label>
    <div className="grid gap-2 md:col-span-2 sm:grid-cols-2">
      <button type="button" onClick={onCancel} className="h-11 rounded border border-black/10 bg-white px-4 text-sm font-black text-ink">Cancel</button>
      <button type="submit" disabled={isSaving} className="h-11 rounded bg-signal px-4 text-sm font-black text-white disabled:bg-zinc-300">{isSaving?'Saving...':address?'Update Address':'Save Address'}</button>
    </div>
  </form>;
}
