'use client';
import Link from 'next/link';
import {cartLineId} from '@/src/domain/cart';
import {useCart} from './context';
import {CartLine} from './line';
import {CartCoupon,CartReward} from './promotions';
import {CartSummary,CartAvailability} from './summary';
import {CartCheckoutButton,CartFinderLink} from './actions';
export function CartScreen(){
  const cart=useCart();
  return <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
    
    <h1 className="text-4xl font-black text-ink">Shopping cart</h1>
    {!cart.lines.ready?<p role="status" className="mt-8">Loading your cart…</p>:!cart.lines.items.length?
      <div className="mt-8 rounded-lg border bg-white p-8 text-center"><p>Your cart is empty.</p><Link href="/parts" className="mt-4 inline-block font-black text-signal">Browse parts</Link></div>:
      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_380px]">
        <div><div className="space-y-3">{cart.lines.items.map(item=><CartLine key={cartLineId(item)} item={item} lines={cart.lines}/>)}</div><CartFinderLink/></div>
        <aside className="h-fit rounded-lg border border-black/10 bg-white p-5 shadow-panel">
          {cart.pricing.bundleProgressMessage?<p className="mb-4 rounded bg-red-50 p-3 text-sm font-black text-signal">{cart.pricing.bundleProgressMessage}</p>:null}
          <CartCoupon coupon={cart.coupon} id="cart-coupon"/><CartReward reward={cart.reward}/>
          <CartSummary cart={cart}/><div className="mt-4 space-y-4"><CartAvailability cart={cart}/><CartCheckoutButton cart={cart}/></div>
        </aside>
      </div>}
  </main>;
}
