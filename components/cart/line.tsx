'use client';
import type {CartItem} from '@/src/domain/storefront';
import {SavedLineFitment} from '../saved-line-fitment';
import type {CartModel} from './model';
import {CartLineImage,CartLineQuantity,CartLineRemove,CartLineDetails} from './line-parts';
import {currentCartItem} from '@/lib/domain/pricing';
import {CartLinePrice} from './price';
export function CartLine({item,lines}:{item:CartItem;lines:CartModel['lines']}){
  item=currentCartItem(item);
  return <article className="rounded-lg border border-black/10 bg-white p-3 shadow-sm">
    <div className="flex gap-3"><CartLineImage item={item}/><div className="min-w-0 flex-1">
      <p className="text-sm font-black leading-5 text-ink">{item.name}</p>
      <p className="mt-1 text-xs font-bold text-steel">{item.sku}</p>
      <CartLineDetails item={item}/><SavedLineFitment item={item}/>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><CartLineQuantity item={item} change={lines.quantity}/>
        <CartLineRemove item={item} remove={lines.remove}/>
      </div>
    </div></div>
    <div className="mt-3 flex justify-between border-t border-black/10 pt-3 text-sm font-black">
      <span><CartLinePrice item={item} unit/> each</span><CartLinePrice item={item}/>
    </div>
  </article>;
}
