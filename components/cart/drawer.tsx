'use client';
import Link from 'next/link';
import {ArrowRight,X} from 'lucide-react';
import {cartLineId} from '@/src/domain/cart';
import {useVehicleContext} from '../vehicle-context';
import type {CartModel} from './model';
import {useCartDialog} from './focus';
import {CartDrawerLine} from './drawer-line';
import {CartDrawerCoupon,CartDrawerReward} from './drawer-promotions';
import {CartDrawerSummary} from './drawer-summary';
import {CartAvailability} from './summary';
import {CartCheckoutButton} from './actions';
export function CartDrawer({cart}:{cart:CartModel}){
  return cart.drawer.isOpen?<DrawerPanel cart={cart}/>:null;
}
function DrawerPanel({cart}:{cart:CartModel}){
  const ref=useCartDialog(cart.drawer.close);
  const availability=cart.lines.availability;
  const hasNotice=availability.commercialRefreshing||availability.commercialNotice||availability.commercialError;
  return <div className="fixed inset-0 z-[70]">
    <button type="button" className="absolute inset-0 bg-black/45" onClick={cart.drawer.close} aria-label="Close cart drawer overlay"/>
    <aside ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="cart-drawer-title" className="absolute right-0 top-0 flex h-dvh max-h-full w-[min(440px,100vw)] flex-col bg-white shadow-2xl outline-none">
      <header className="flex shrink-0 items-center justify-between border-b border-black/10 px-5 py-4">
        <h2 id="cart-drawer-title" className="text-2xl font-black">Your Cart ({cart.lines.items.length})</h2>
        <button type="button" onClick={cart.drawer.close} aria-label="Close cart drawer" className="grid h-10 w-10 place-items-center"><X/></button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
        <DrawerLines cart={cart}/><DrawerVehicleLink close={cart.drawer.close}/>
        <CartDrawerCoupon coupon={cart.coupon}/><CartDrawerReward reward={cart.reward}/>
        <CartDrawerSummary totals={cart.totals}/>
      </div>
      <footer className="shrink-0 border-t border-black/10 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {hasNotice?<div className="mb-3"><CartAvailability cart={cart}/></div>:null}
        <nav className="grid gap-2" aria-label="Cart actions">
          <CartCheckoutButton cart={cart}/>
          <Link href="/cart" onClick={cart.drawer.close} className="inline-flex h-11 items-center justify-center rounded border border-black/15 text-sm font-black">View Full Cart</Link>
          <button type="button" onClick={cart.drawer.close} className="min-h-10 text-sm font-bold text-steel hover:text-ink">Continue Shopping</button>
        </nav>
      </footer>
    </aside>
  </div>;
}
function DrawerLines({cart}:{cart:CartModel}){
  return <>
    {cart.lines.recent?<p role="status" className="sr-only">Recently added: {cart.lines.recent.name}</p>:null}
    {cart.lines.items.length?<div className="space-y-3">{cart.lines.items.map(item=><CartDrawerLine key={cartLineId(item)} item={item} lines={cart.lines}/>)}</div>:<p className="p-6 text-center font-bold text-steel">Your cart is empty.</p>}
    {cart.pricing.bundleProgressMessage?<p className="mt-3 text-xs font-semibold leading-5 text-steel">{cart.pricing.bundleProgressMessage}</p>:null}
  </>;
}
function DrawerVehicleLink({close}:{close:()=>void}){
  const {changeVehicle}=useVehicleContext();
  return <button type="button" onClick={()=>{close();changeVehicle();}} className="mt-4 inline-flex min-h-10 items-center gap-1 text-left text-xs font-bold text-steel hover:text-ink">
    Shop parts for another vehicle <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden/>
  </button>;
}
