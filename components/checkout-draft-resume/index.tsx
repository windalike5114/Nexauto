'use client';
import {useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {requestDraftResume,type DraftReturnSummary} from '@/src/interface/checkout-draft-followup';
import {useCart} from '../cart';
import {formatMoney} from '@/src/interface/format';

export function CheckoutDraftResume({saved}:{saved:DraftReturnSummary}){
  const cart=useCart(),router=useRouter();
  const [pending,setPending]=useState(false),[error,setError]=useState('');
  async function start(){
    if(pending||!cart.lines.ready)return;
    setPending(true);setError('');
    const result=await requestDraftResume(saved.revision);
    if(!result.ok){setError(result.error.message);setPending(false);return;}
    cart.lines.replace(result.value);cart.drawer.close();router.push('/checkout');
  }
  return <main className="mx-auto max-w-xl space-y-6 px-4 py-10">
    <h1 className="text-3xl font-bold">Your saved checkout</h1>
    <p className="break-all text-sm text-steel">{saved.email}</p>
    <div className="divide-y rounded-xl border border-black/10 bg-white px-5">{saved.items.map((item,index)=><div key={item.lineId??`${item.sku}-${index}`} className="flex justify-between gap-4 py-5">
      <div><p className="font-bold">{item.name}</p><p className="mt-1 text-sm text-steel">{item.qty} × {item.sku}</p>
        {typeof item.attributes.vehicle==='string'&&item.attributes.vehicle?<p className="mt-1 text-sm text-steel">{item.attributes.vehicle}</p>:null}</div>
      <p className="shrink-0 font-bold">{formatMoney(item.price*item.qty)}</p></div>)}</div>
    {cart.lines.items.length?<p className="text-sm text-steel">Continuing replaces this browser’s cart and saved checkout details with these items.</p>:null}
    {error?<p role="alert" className="text-sm text-signal">{error}</p>:null}
    <button type="button" disabled={pending||!cart.lines.ready} onClick={start} className="min-h-12 w-full rounded-lg bg-signal px-5 font-bold text-white disabled:bg-zinc-300">
      {pending?'Opening checkout…':'Continue to checkout'}</button>
    <Link href="/cart" className="inline-flex min-h-11 items-center font-semibold">Keep current cart</Link>
  </main>;
}
export function CheckoutDraftUnavailable(){return <main className="mx-auto max-w-xl space-y-5 px-4 py-12">
  <h1 className="text-3xl font-bold">Saved checkout unavailable</h1><p>This link may have expired or your order may already have been started.</p>
  <Link href="/cart" className="inline-flex min-h-11 items-center font-semibold">View current cart</Link>
</main>;}
