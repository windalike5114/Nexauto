'use client';
import type {CartModel} from './model';

export function CartDrawerCoupon({coupon}:{coupon:CartModel['coupon']}){
  return <section className="mt-5 border-t border-black/10 pt-4">
    <label htmlFor="drawer-coupon" className="text-xs font-black text-steel">Coupon code</label>
    <div className="mt-2 flex gap-2">
      <input id="drawer-coupon" value={coupon.draft} maxLength={64} onChange={event=>coupon.setDraft(event.target.value)} placeholder="Enter code"
        className="h-10 min-w-0 flex-1 rounded border border-black/10 bg-white px-3 text-sm font-bold"/>
      <button type="button" onClick={coupon.apply} disabled={coupon.pending} className="h-10 rounded bg-ink px-3 text-xs font-black text-white disabled:bg-zinc-300">{coupon.pending?'Checking':'Apply'}</button>
    </div>
    {coupon.code?<div className="mt-2 flex items-center justify-between gap-3 text-xs font-bold text-emerald-800">
      <p role="status">{coupon.appliedDiscount>0?`Applied: ${coupon.code}`:`${coupon.code} saved. Automatic offer applied.`}</p><button type="button" onClick={coupon.clear} className="min-h-9 font-black underline">Remove</button>
    </div>:null}
    {coupon.error?<p role="alert" className="mt-2 text-xs font-bold text-signal">{coupon.error}</p>:null}
  </section>;
}
export function CartDrawerReward({reward}:{reward:CartModel['reward']}){
  if(['guest','used','unavailable'].includes(reward.status))return null;
  if(reward.blocked)return <p className="mt-3 text-xs font-bold text-steel">Welcome coupon saved · cannot combine with promotional prices.</p>;
  if(reward.status==='applied'&&reward.appliedDiscount===0)return <p className="mt-3 text-xs font-bold text-steel">Automatic offer applied. Your welcome coupon is saved.</p>;
  return <section className="mt-3 flex items-center justify-between gap-3 text-xs font-bold text-steel">
    <p>{reward.status==='applied'?'10% off applied':'10% off welcome coupon'}</p>
    <button type="button" onClick={reward.status==='applied'?reward.remove:reward.apply} className="min-h-9 font-black text-ink underline">{reward.status==='applied'?'Remove':'Apply'}</button>
  </section>;
}
