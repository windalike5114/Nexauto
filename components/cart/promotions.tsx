'use client';
import {Gift} from 'lucide-react';
import {formatMoney} from '@/src/interface/format';
import type {CartModel} from './model';
export function CartCoupon({coupon,id}:{coupon:CartModel['coupon'];id:string}){
  return <section className="mb-4 rounded-lg border border-black/10 bg-zinc-50 p-3">
    <label htmlFor={id} className="text-xs font-black uppercase tracking-[0.14em] text-steel">Coupon code</label>
    <div className="mt-2 flex gap-2">
      <input id={id} value={coupon.draft} maxLength={64} onChange={event=>coupon.setDraft(event.target.value)} placeholder="Enter code"
        className="h-10 min-w-0 flex-1 rounded border border-black/10 bg-white px-3 text-sm font-bold"/>
      <button type="button" onClick={coupon.apply} disabled={coupon.pending} className="h-10 rounded bg-ink px-3 text-xs font-black text-white disabled:bg-zinc-300">{coupon.pending?'Checking':'Apply'}</button>
    </div>
    {coupon.code?<div className="mt-3 flex items-center justify-between gap-3 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
      <span>{coupon.appliedDiscount>0?`Applied: ${coupon.code}`:`${coupon.code} saved. The automatic offer gives you a lower total.`}</span>
      <button type="button" onClick={coupon.clear} className="font-black">Remove</button>
    </div>:null}
    {!coupon.code&&coupon.draft?<button type="button" onClick={coupon.clear} className="mt-2 text-sm font-bold underline">Remove code</button>:null}
    {coupon.error?<p role="alert" className="mt-2 text-xs font-bold text-signal">{coupon.error}</p>:null}
  </section>;
}
export function CartReward({reward}:{reward:CartModel['reward']}){
  if(['guest','used','unavailable'].includes(reward.status))return null;
  if(reward.blocked)return <p className="mb-4 text-sm font-bold text-steel">Your 10% welcome coupon is saved. It cannot be combined with these promotional prices.</p>;
  if(reward.status==='applied'&&reward.appliedDiscount===0)return <p className="mb-4 text-sm font-bold text-steel">The automatic offer gives you a lower total. Your welcome coupon is saved.</p>;
  return <section className="mb-4 flex gap-3 rounded-lg border border-red-100 bg-red-50 p-3">
    <Gift className="mt-1 h-5 w-5 shrink-0 text-signal"/><div>
      <p className="text-sm font-black">{reward.status==='applied'?'10% off applied':'10% off welcome coupon'}</p>
      <p className="mt-1 text-xs font-bold text-steel">{reward.status==='applied'?`-${formatMoney(reward.appliedDiscount)}`:'One-time use'}</p>
      <button type="button" onClick={reward.status==='applied'?reward.remove:reward.apply} className="mt-2 h-9 rounded bg-ink px-3 text-xs font-black text-white">{reward.status==='applied'?'Remove':'Apply'}</button>
    </div>
  </section>;
}
