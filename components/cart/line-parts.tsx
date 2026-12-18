'use client';
import Image from 'next/image';
import {Minus,Plus,Trash2} from 'lucide-react';
import type {CartItem} from '@/src/domain/storefront';
import {cartLineId} from '@/src/domain/cart';
import {formatAttributeName} from '@/src/interface/format';
import type {CartModel} from './model';
export function CartLineImage({item}:{item:CartItem}){
  return <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded bg-zinc-50">
    {item.imageUrl?<Image src={item.imageUrl} alt="" fill className="object-contain p-2" sizes="80px"/>:
      <span className="grid h-full place-items-center text-xs font-black text-steel">NexAuto</span>}
  </div>;
}
export function CartLineQuantity({item,change}:{item:CartItem;change:CartModel['lines']['quantity']}){
  const id=cartLineId(item);
  return <div className="grid h-11 w-36 shrink-0 grid-cols-3 rounded border border-black/10">
    <button type="button" onClick={()=>change(id,item.qty-1)} aria-label={`Decrease quantity of ${item.name}`}><Minus className="mx-auto h-3.5 w-3.5"/></button>
    <input aria-label={`Quantity of ${item.name}`} type="number" min={1} max={99} value={item.qty}
      onChange={event=>change(id,Number(event.target.value))} className="min-w-0 border-x border-black/10 text-center text-sm font-black"/>
    <button type="button" onClick={()=>change(id,item.qty+1)} aria-label={`Increase quantity of ${item.name}`}><Plus className="mx-auto h-3.5 w-3.5"/></button>
  </div>;
}
export function CartLineDetails({item}:{item:CartItem}){
  const vehicle=item.attributes.vehicle||[
    [item.attributes.vehicle_year,item.attributes.vehicle_make,item.attributes.vehicle_model].filter(Boolean).join(' '),
    item.attributes.vehicle_body_chassis??item.attributes.vehicle_body].filter(Boolean).join(' · ');
  const hidden=new Set(['vehicle_selection','vehicle_fitment_status','vehicle_fitment_condition','supplier_ref',
    'supplier_part_number','vehicle','vehicle_application_id','vehicle_fitment_application_id','vehicle_catalog_application_id',
    'vehicle_make','vehicle_model','vehicle_year','vehicle_series','vehicle_body','vehicle_body_chassis']);
  return <div className="mt-2 space-y-2 text-xs font-bold text-steel">
    {vehicle?<p>For: {vehicle}</p>:null}
    <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-2">{Object.entries(item.attributes).filter(([key,value])=>!hidden.has(key)&&String(value??'').trim()).map(([key,value])=>
      <div key={key} className="flex flex-wrap gap-x-1"><dt className="font-medium">{formatAttributeName(key)}:</dt><dd>{String(value)}</dd></div>)}</dl>
  </div>;
}
export function CartLineRemove({item,remove}:{item:CartItem;remove:CartModel['lines']['remove']}){
  return <button type="button" onClick={()=>remove(cartLineId(item))} className="min-h-11 text-xs font-black text-steel hover:text-signal" aria-label={`Remove ${item.name}`}><Trash2 className="inline h-4 w-4"/> Remove</button>;
}
