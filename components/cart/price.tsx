'use client';
import type {CartItem} from '@/src/domain/storefront';
import {cartLineId} from '@/src/domain/cart';
import {useCart} from './context';
import {cartLineAmounts} from '@/lib/domain/pricing';
import {formatMoney} from '@/src/interface/format';
import {useCampaign} from '@/components/campaign';

export function CartLinePrice({item,pricing,unit=false}:{item:CartItem;pricing?:import('@/lib/domain/pricing').CartPricingSummary;unit?:boolean}) {
  useCampaign();
  const cart=useCart();
  const line=(pricing??cart.pricing).lineAmounts?.find(line=>line.id===cartLineId(item));
  const fallback=cartLineAmounts(item);
  const divisor=unit?item.qty:1;
  const total=(line?.total??fallback.total)/divisor;
  const reference=line&&line.reference>line.total?line.reference/divisor:fallback.reference===undefined?undefined:fallback.reference/divisor;
  return <span className="inline-flex flex-wrap items-baseline justify-end gap-x-2">
    {reference!==undefined?<><span className="sr-only">Reference price </span><s className="text-xs font-bold text-steel">{formatMoney(reference)}</s>
      <span className="sr-only">Current price </span></>:null}
    <span>{formatMoney(total)}</span>
  </span>;
}
