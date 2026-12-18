'use client';
import Link from 'next/link';
import type { CheckoutLinkSelection } from '@/src/domain/checkout-link';
import { formatMoney } from '@/src/interface/format';
import { useCheckoutLink } from './use-checkout-link';

export function CheckoutLink({ selection }: { selection: CheckoutLinkSelection }) {
  const { start, error, confirm } = useCheckoutLink(selection);
  if (!confirm && !error) return <main className="mx-auto max-w-xl px-4 py-12"><p role="status">Opening checkout…</p></main>;
  return <main className="mx-auto max-w-xl space-y-5 px-4 py-12">
    <h1 className="text-3xl font-bold">Continue to checkout</h1>
    <div><p className="font-bold">{selection.vehicle.year} {selection.vehicle.make} {selection.vehicle.model}</p>
      <p className="mt-1 text-sm text-steel">{selection.vehicle.engine} · {selection.vehicle.bodyConfiguration}</p></div>
    {selection.items.map(item => <div key={item.sku} className="flex justify-between gap-4 border-y border-black/10 py-4">
      <div><p className="font-bold">{item.name}</p><p className="mt-1 text-sm text-steel">{item.qty} × {item.sku}</p></div>
      <p className="font-bold">{formatMoney(item.price * item.qty)}</p>
    </div>)}
    {confirm ? <p className="text-sm">Continuing will replace the items currently in your cart with the items above.</p> : null}
    {error ? <p role="alert" className="text-sm text-signal">{error}</p> : null}
    <button type="button" onClick={start} className="min-h-12 w-full rounded bg-signal px-5 font-bold text-white">{error ? 'Try again' : 'Continue with these items'}</button>
    <Link href="/cart" className="inline-flex min-h-11 items-center font-bold">Keep current cart</Link>
  </main>;
}

export function CheckoutLinkUnavailable({ message }: { message: string }) {
  return <main className="mx-auto max-w-xl space-y-5 px-4 py-12">
    <h1 className="text-3xl font-bold">Checkout unavailable</h1>
    <p role="alert">{message}</p>
    <Link href="/contact" className="inline-flex min-h-11 items-center font-bold">Contact us</Link>
  </main>;
}
