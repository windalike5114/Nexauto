'use client';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import type {CartModel} from './model';
import {checkoutMarketing} from '@/src/interface/marketing';
export function CartCheckoutButton({cart}:{cart:CartModel}){
  const router=useRouter(),availability=cart.lines.availability;
  const disabled=!cart.lines.ready||!cart.lines.items.length||availability.commercialRefreshing||Boolean(availability.commercialError)||cart.coupon.pending;
  async function checkout(){
    if(disabled)return;
    if(cart.coupon.draft.trim()&&!cart.coupon.code){await cart.coupon.apply();return;}
    checkoutMarketing(cart.lines.items,cart.totals.subtotal-cart.totals.discount);
    cart.drawer.close();router.push('/checkout');
  }
  return <button type="button" disabled={disabled} onClick={checkout} className="h-12 w-full rounded bg-signal px-5 font-black text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-zinc-300">Continue to checkout</button>;
}
export function CartFinderLink({close}:{close?:()=>void}){
  return <Link href="/parts#change-vehicle" onClick={close} className="mt-4 inline-flex min-h-11 items-center text-sm font-bold text-steel hover:text-ink">Shop parts for another vehicle →</Link>;
}
