'use client';
import Link from 'next/link';
import {useEffect} from 'react';
import {ArrowLeft} from 'lucide-react';
import {useCart} from '../cart';
import {useDelivery} from './use-delivery';
import {usePayment} from './use-payment';
import {useCheckoutProgress} from './use-progress';
import {ContactStep} from './contact-step';
import {DeliveryFields} from './delivery-fields';
import {PaymentStep} from './payment-step';
import {CheckoutOrderSummary,MobileOrderSummary} from './order-summary';
import {calculateCartPricing,calculateOrderTotals} from '@/lib/domain/pricing';
function useCheckoutModel(){
  const source=useCart(),delivery=useDelivery(source.reward);
  const pricing=calculateCartPricing(source.lines.items,{welcomeRewardEligible:source.reward.status==='applied',couponDiscount:source.coupon.discount,coupon:source.coupon.benefit,destination:delivery.address});
  const cart={...source,pricing,coupon:{...source.coupon,appliedDiscount:pricing.couponDiscount??source.coupon.discount},
    totals:calculateOrderTotals(pricing,source.coupon.discount+source.reward.discount,delivery.address)};
  const flow=useCheckoutProgress(cart,delivery),payment=usePayment(cart,delivery);
  useEffect(()=>{if(!flow.loading)document.getElementById(`checkout-step-${flow.step}`)?.focus();},[flow.step,flow.loading]);
  return {cart,delivery,flow,payment,busy:flow.loading||flow.saving||payment.pending};
}

export function CheckoutScreen(){
  const model=useCheckoutModel();
  if(!model.cart.lines.ready||!model.delivery.ready||model.flow.loading)return <CheckoutLoading/>;
  if(!model.cart.lines.items.length)return <EmptyCheckout/>;
  return <CheckoutContent model={model}/>;
}

function CheckoutContent({model}:{model:ReturnType<typeof useCheckoutModel>}){
  const {cart,delivery,flow,payment,busy}=model;
  return <main className="min-h-screen bg-zinc-50 text-ink"><div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
    <Link href="/cart" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-steel"><ArrowLeft aria-hidden className="h-4 w-4"/>Back to cart</Link>
    <h1 className="mt-2 text-3xl font-bold tracking-tight">Checkout</h1>
    <MobileOrderSummary cart={cart}/>
    <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-4">
        <CheckoutErrors delivery={delivery} flow={flow}/>
        <ContactStep delivery={delivery} flow={flow} busy={busy}/>
        <DeliveryFields delivery={delivery} flow={flow} busy={busy}/>
        <PaymentStep cart={cart} delivery={delivery} flow={flow} payment={payment} busy={busy}/>
      </div>
      <CheckoutOrderSummary cart={cart}/>
    </div>
  </div></main>;
}
function CheckoutErrors({delivery,flow}:Pick<ReturnType<typeof useCheckoutModel>,'delivery'|'flow'>){
  return <>{delivery.error?<p role="alert" className="rounded-lg bg-red-50 p-4 text-sm font-semibold text-signal">{delivery.error}</p>:null}
    {flow.error?<div role="alert" className="rounded-lg bg-red-50 p-4 text-sm font-semibold text-signal">{flow.error}
      <button type="button" onClick={flow.retry} disabled={flow.saving} className="ml-3 min-h-11 underline underline-offset-4">Reload saved details</button>
    </div>:null}</>;
}

function CheckoutLoading(){
  return <main className="mx-auto max-w-6xl px-4 py-12"><p role="status">Loading checkout…</p></main>;
}

function EmptyCheckout(){
  return <main className="mx-auto max-w-6xl px-4 py-12"><h1 className="text-3xl font-bold">Your cart is empty</h1>
    <Link href="/shop" className="mt-6 inline-flex min-h-11 items-center font-semibold text-signal">Browse parts</Link></main>;
}
