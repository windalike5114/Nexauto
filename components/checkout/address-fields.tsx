'use client';
import {Loader2,MapPin,Search} from 'lucide-react';
import type {CheckoutAddressModel,DeliveryField} from './use-checkout-address';
import {CheckoutField} from './checkout-field';
import {DeliveryAddressType} from '../delivery-preferences';

type Field={key:DeliveryField;label:string;autoComplete:string;required?:boolean;maxLength:number;wide?:boolean};
const fields:Field[]=[
  {key:'line2',label:'Apartment, suite, etc. (optional)',autoComplete:'address-line2',maxLength:160,wide:true},
  {key:'suburb',label:'Suburb (optional)',autoComplete:'address-level3',maxLength:80},
  {key:'city',label:'City / town',autoComplete:'address-level2',required:true,maxLength:80},
  {key:'region',label:'Region (optional)',autoComplete:'address-level1',maxLength:80},
  {key:'postcode',label:'Postcode',autoComplete:'postal-code',required:true,maxLength:10},
];
type Props={kind:'billing'|'shipping';model:CheckoutAddressModel};

export function CheckoutAddressFields({kind,model}:Props){
  return <fieldset id={`checkout-${kind}-address`} className="min-w-0">
    <legend className="mb-5 text-xl font-bold text-ink">{kind==='billing'?'Billing address':'Shipping address'}</legend>
    <div className="grid gap-4 sm:grid-cols-2">
      <CheckoutField id={`${kind}-recipientName`} label="Full name" value={model.address.recipientName} change={value=>model.change('recipientName',value)} autoComplete={`${kind} name`} required maxLength={120}/>
      <CheckoutField id={`${kind}-phone`} label="Phone number" type="tel" value={model.address.phone} change={value=>model.change('phone',value)} autoComplete={`${kind} tel`} required maxLength={40}/>
    </div>
    {kind==='shipping'?<div className="mt-4"><DeliveryAddressType value={model.address.addressType} change={addressType=>model.changePreferences({addressType})}/></div>:null}
    <AddressSearch kind={kind} model={model}/>
    <div className="mt-4 grid gap-4 sm:grid-cols-2">{fields.map(field=><div key={field.key} className={field.wide?'sm:col-span-2':undefined}>
      <CheckoutField id={`${kind}-${field.key}`} label={field.label} value={model.address[field.key]??''} change={value=>model.change(field.key,value)} autoComplete={`${kind} ${field.autoComplete}`} required={field.required} maxLength={field.maxLength}/>
    </div>)}<label className="text-sm font-semibold text-ink sm:col-span-2">Country / region
      <input value="New Zealand" readOnly autoComplete={`${kind} country-name`} className="mt-2 h-12 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-base font-normal text-steel"/>
    </label></div>
  </fieldset>;
}

function AddressSearch({kind,model}:Props){
  return <div className="relative mt-4">
    <label htmlFor={`checkout-${kind}-line1`} className="text-sm font-semibold text-ink">Street address</label>
    <div className="relative mt-2"><Search aria-hidden className="pointer-events-none absolute left-3 top-4 h-4 w-4 text-steel"/>
      <input id={`checkout-${kind}-line1`} value={model.address.line1} onChange={event=>model.change('line1',event.target.value)} placeholder="Start typing your NZ address" autoComplete={`${kind} address-line1`} required maxLength={160}
        className="h-12 w-full rounded-lg border border-zinc-300 pl-10 pr-11 text-base outline-none focus:border-ink focus:ring-2 focus:ring-ink/10"/>
      {model.search.loading||model.details.loading?<Loader2 aria-label="Finding addresses" className="absolute right-3 top-4 h-4 w-4 animate-spin"/>:null}
    </div>
    {model.search.rows.length?<div className="absolute z-20 mt-2 max-h-72 w-full overflow-y-auto rounded-xl border border-black/10 bg-white shadow-xl">
      {model.search.rows.map(row=><button key={row.placeId} type="button" disabled={model.details.loading} onClick={()=>model.select(row)} className="flex w-full items-start gap-3 border-b px-4 py-3 text-left text-sm hover:bg-zinc-50 disabled:opacity-50"><MapPin aria-hidden className="h-4 w-4 shrink-0 text-signal"/><span>{row.formatted}</span></button>)}
    </div>:null}
    {model.details.error||model.search.error?<p role="alert" className="mt-2 text-sm text-red-700">{model.details.error||model.search.error}</p>:null}
  </div>;
}
