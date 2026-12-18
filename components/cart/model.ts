'use client';
import {useCallback,useEffect,useState} from 'react';
import type {CartItem} from '@/src/domain/storefront';
import {calculateCartPricing,calculateOrdinaryCartPricing,calculateOrderTotals,cartHasCampaign} from '@/lib/domain/pricing';
import {stableCheckoutRequest} from '@/src/interface/cart';
import {useCartLines} from './use-lines';
import {useCartCoupon} from './use-coupon';
import {useCartReward} from './use-reward';
import {useCampaign} from '@/components/campaign';
import {welcomeCouponEnabled} from '@/src/domain/campaign';
import {usePathname} from 'next/navigation';

export function useCartModel(){
  useCampaign();
  const [isOpen,setOpen]=useState(false),open=useCallback(()=>setOpen(true),[]),close=useCallback(()=>setOpen(false),[]);
  const pathname=usePathname();
  const active=isOpen||pathname==='/cart'||pathname==='/checkout';
  const lines=useCartLines(active),ordinary=calculateOrdinaryCartPricing(lines.items);
  const reward=useCartReward({subtotalAfterBundle:ordinary.subtotal,blocked:!welcomeCouponEnabled()||cartHasCampaign(lines.items),active});
  const coupon=useCartCoupon(Math.max(0,ordinary.subtotal-reward.discount),active);
  const pricing=calculateCartPricing(lines.items,{welcomeRewardEligible:reward.status==='applied',couponDiscount:coupon.discount,coupon:coupon.benefit});
  const {clear:clearLines}=lines,{clear:clearCoupon}=coupon,{remove:removeReward}=reward;
  const clear=useCallback(()=>{clearLines();clearCoupon();removeReward();},[clearLines,clearCoupon,removeReward]);
  useEffect(()=>{window.addEventListener('nexauto:checkout-complete',clear);
    return()=>window.removeEventListener('nexauto:checkout-complete',clear);},[clear]);
  return {lines:{...lines,add:(item:CartItem)=>{lines.add(item);open();},clear},
    coupon:{...coupon,appliedDiscount:pricing.couponDiscount??coupon.discount},
    reward:{...reward,appliedDiscount:pricing.welcomeDiscount??reward.discount},
    pricing,totals:calculateOrderTotals(pricing,coupon.discount+reward.discount),drawer:{isOpen,open,close},
    checkoutRequest:stableCheckoutRequest};
}
export type CartModel=ReturnType<typeof useCartModel>;
