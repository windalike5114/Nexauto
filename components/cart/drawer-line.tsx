'use client';
import {currentCartItem} from '@/lib/domain/pricing';
import Image from 'next/image';
import {Trash2} from 'lucide-react';
import type {CartItem} from '@/src/domain/storefront';
import {cartLineId} from '@/src/domain/cart';
import {SavedLineFitment} from '../saved-line-fitment';
import type {CartModel} from './model';
import {CartLineQuantity} from './line-parts';
import {CartLinePrice} from './price';

export function CartDrawerLine({item,lines}:{item:CartItem;lines:CartModel['lines']}){
  item=currentCartItem(item);
  return <article className="grid min-w-0 grid-cols-[56px_minmax(0,1fr)] gap-x-3 break-words border-b border-black/10 pb-3 last:border-b-0 last:pb-0">
    <DrawerLineImage item={item}/>
    <div className="min-w-0">
      <p title={item.name} className="line-clamp-2 text-sm font-black leading-5 text-ink">{item.name}</p>
      <p className="mt-0.5 text-xs font-bold text-steel">{item.sku}</p>
    </div>
    <DrawerLineVehicle item={item}/>
    <div className="col-span-2"><SavedLineFitment item={item}/></div>
    <div className="col-span-2 mt-2 flex items-center gap-3">
      <CartLineQuantity item={item} change={lines.quantity}/>
      <div className="ml-auto text-right">
        <p className="text-sm font-black"><CartLinePrice item={item}/></p>
        {item.qty>1?<p className="text-[11px] leading-4 text-steel"><CartLinePrice item={item} unit/> each</p>:null}
      </div>
      <button type="button" onClick={()=>lines.remove(cartLineId(item))} aria-label={`Remove ${item.name}`} title="Remove item"
        className="grid h-9 w-9 shrink-0 place-items-center rounded text-steel hover:bg-zinc-100 hover:text-signal"><Trash2 className="h-4 w-4"/></button>
    </div>
  </article>;
}
function DrawerLineImage({item}:{item:CartItem}){
  return <div className="relative h-14 w-14 overflow-hidden rounded bg-zinc-50">
    {item.imageUrl?<Image src={item.imageUrl} alt="" fill sizes="56px" className="object-contain p-1"/>:
      <span className="grid h-full place-items-center text-[10px] font-black text-steel">NexAuto</span>}
  </div>;
}
function DrawerLineVehicle({item}:{item:CartItem}){
  const vehicle=item.attributes.vehicle||[
    [item.attributes.vehicle_year,item.attributes.vehicle_make,item.attributes.vehicle_model].filter(Boolean).join(' '),
    item.attributes.vehicle_body_chassis??item.attributes.vehicle_body].filter(Boolean).join(' · ');
  return vehicle?<p title={`For: ${vehicle}`} className="col-span-2 mt-2 truncate text-xs font-semibold text-steel">For: {vehicle}</p>:null;
}
