import Link from 'next/link';
import {ChevronDown} from 'lucide-react';
import {formatMoney} from '@/src/interface/format';
import {cartLineId} from '@/src/domain/cart';
import {CartSummary, CartLinePrice, type CartModel} from '../cart';
import {SavedLineFitment} from '../saved-line-fitment';

export function CheckoutOrderSummary({cart}: {cart: CartModel}) {
  return <aside className="hidden self-start rounded-xl border border-black/10 bg-white p-6 shadow-sm lg:sticky lg:top-6 lg:block">
    <div className="flex items-center justify-between gap-4"><h2 className="text-lg font-bold">Your order</h2><EditOrder/></div>
    <CheckoutLines cart={cart}/>
    <div className="mt-5"><CartSummary cart={cart}/></div>
  </aside>;
}

export function MobileOrderSummary({cart}: {cart: CartModel}) {
  return <details className="group mt-5 rounded-xl border border-black/10 bg-white px-5 lg:hidden">
    <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-3 text-sm font-bold">
      <span className="inline-flex items-center gap-2">Your order<ChevronDown aria-hidden className="h-4 w-4 transition-transform group-open:rotate-180"/></span>
      <span>NZ{formatMoney(cart.totals.grandTotal)}</span>
    </summary>
    <div className="pb-5"><CheckoutLines cart={cart}/><div className="mt-5"><CartSummary cart={cart}/></div><div className="mt-3"><EditOrder/></div></div>
  </details>;
}

function EditOrder() {
  return <Link href="/cart" className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">Edit order</Link>;
}

function CheckoutLines({cart}: {cart: CartModel}) {
  return <ul className="mt-3 divide-y divide-black/10">{cart.lines.items.map(item => <li key={cartLineId(item)} className="py-4">
    <div className="flex justify-between gap-3 text-sm font-bold"><span>{item.name}</span><CartLinePrice item={item} pricing={cart.pricing}/></div>
    <p className="mt-1 text-xs text-steel">Qty {item.qty} · {item.sku}</p>
    {item.attributes.vehicle ? <p className="mt-2 text-xs font-medium">For: {item.attributes.vehicle}</p> : null}<SavedLineFitment item={item}/>
  </li>)}</ul>;
}
