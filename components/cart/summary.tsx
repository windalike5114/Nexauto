'use client';
import {ShippingProgress} from './shipping-progress';
import {cartDrawerAmounts} from '@/src/interface/cart';
import type {CartModel} from './model';
function SummaryRow({label,value,strong=false}:{label:string;value:string;strong?:boolean}){
  return <div className={`flex justify-between gap-3 ${strong?'border-t border-black/10 pt-3 text-lg font-black text-ink':''}`}><span>{label}</span><span>{value}</span></div>;
}
export function CartSummary({cart}:{cart:CartModel}){
  const amounts=cartDrawerAmounts(cart.totals);
  return <div className="space-y-2 text-sm font-bold text-steel">
    <ShippingProgress totals={cart.totals}/>
    <SummaryRow label="Subtotal" value={amounts.subtotal}/>
    {amounts.discount?<SummaryRow label="Discount" value={`−${amounts.discount}`}/>:null}
    <SummaryRow label="Shipping" value={amounts.shipping}/>
    <SummaryRow label={cart.totals.shippingPending?"Total before shipping":"Total"} value={`NZD ${amounts.total}`} strong/>
  </div>;
}
export function CartAvailability({cart}:{cart:CartModel}){
  const state=cart.lines.availability;
  return <div className="space-y-2 text-sm font-bold">
    {state.commercialRefreshing?<p role="status">Checking prices and availability…</p>:null}
    {state.commercialNotice?<p role="status">{state.commercialNotice}</p>:null}
    {state.commercialError?<p role="alert" className="text-signal">{state.commercialError} <button type="button" onClick={state.retry} className="underline">Retry availability</button></p>:null}
  </div>;
}
