import Image from 'next/image';
import type { ReactNode } from 'react';
import type { SavedCheckoutSummary } from '@/src/interface/saved-checkout';
const money = (minor: number) => new Intl.NumberFormat('en-NZ', { style: 'currency', currency: 'NZD', currencyDisplay: 'code' }).format(minor / 100);

export function SavedCheckoutLayout({ order, children, paymentDisabled }: { order: SavedCheckoutSummary; children?: ReactNode; paymentDisabled: boolean }) {
  return <main className="bg-slate-50 px-4 py-10 sm:px-6"><div className="mx-auto max-w-5xl">
    <h1 className="text-3xl font-bold tracking-tight text-ink">Your saved checkout</h1>
    <div className="mt-7 grid items-start gap-6 lg:grid-cols-[1fr_380px]">
      {children}
      <section className="rounded-xl border border-black/10 bg-white p-6">
        <h2 className="text-xl font-bold">Your order</h2>
        <ul className="mt-5 divide-y divide-black/10">{order.items.map((item, index) => <li key={index} className="flex gap-3 py-4">
          {item.imageUrl ? <Image src={item.imageUrl} alt="" width={56} height={56} unoptimized className="h-14 w-14 object-contain" /> : null}
          <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{item.name}</p><p className="mt-1 text-xs text-steel">Qty {item.quantity}</p></div>
          <p className="whitespace-nowrap text-sm font-semibold">{money(item.lineTotalMinor)}</p>
        </li>)}</ul>
        <div className="mt-3 flex justify-between border-t border-black/10 pt-5 text-lg font-bold"><span>Total</span><span>{money(order.totalMinor)}</span></div>
        <form action="/checkout/saved/pay" method="post" className="mt-6">
          <input type="hidden" name="order" value={order.orderId} /><input type="hidden" name="revision" value={order.deliveryRevision} />
          <button disabled={paymentDisabled} className="h-12 w-full rounded-lg bg-signal px-4 font-bold text-white disabled:cursor-not-allowed disabled:bg-zinc-300">Continue to secure payment</button>
        </form>
      </section>
    </div>
  </div></main>;
}
