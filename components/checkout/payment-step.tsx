'use client';
import Image from 'next/image';
import {ArrowRight, Loader2, LockKeyhole} from 'lucide-react';
import {CartAvailability, CartCoupon, type CartModel} from '../cart';
import {CheckoutStep} from './step';
import {deliveryProgress, type ProgressModel} from './use-progress';
import type {DeliveryModel} from './use-delivery';
import type {usePayment} from './use-payment';

export function PaymentStep({cart, delivery, flow, payment, busy}: {cart: CartModel; delivery: DeliveryModel;
  flow: ProgressModel; payment: ReturnType<typeof usePayment>; busy: boolean}) {
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || payment.disabled) return;
    const saved = await flow.save(deliveryProgress(delivery));
    if (saved) await payment.submit(event, saved.revision);
  }
  return <CheckoutStep number={3} title="Payment" active={flow.step === 3} complete={false} disabled={busy} edit={() => flow.setStep(3)}>
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="min-w-0 space-y-5">
        <details className="rounded-lg border border-black/10 px-4">
          <summary className="min-h-12 cursor-pointer py-3 text-sm font-semibold">
            {cart.coupon.code ? `Promo code: ${cart.coupon.code} · ${cart.coupon.appliedDiscount > 0 ? 'Applied' : 'Saved'}` : 'Have a promo code?'}
          </summary>
          <div className="pb-4"><CartCoupon coupon={cart.coupon} id="checkout-coupon"/></div>
        </details>
        <CartAvailability cart={cart}/>
        {payment.error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-signal">{payment.error}</p> : null}
        <button type="submit" disabled={busy || payment.disabled} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-signal px-4 font-bold text-white hover:bg-ink disabled:cursor-not-allowed disabled:bg-zinc-300">
          {busy ? <Loader2 aria-hidden className="h-4 w-4 animate-spin"/> : <LockKeyhole aria-hidden className="h-4 w-4"/>}
          {payment.pending ? 'Opening secure payment' : 'Continue to secure payment'}
          {!busy ? <ArrowRight aria-hidden className="h-4 w-4"/> : null}
        </button>
        <PaymentMethods total={cart.totals.grandTotal}/>
      </fieldset>
    </form>
  </CheckoutStep>;
}

function PaymentMethods({total}: {total: number}) {
  const cents = Math.round(total * 100);
  const eligible = cents >= 100 && cents <= 400000;
  return <div><ul aria-label="Payment methods on secure checkout" className="flex flex-wrap items-center justify-center gap-2">
      {[{name: 'Visa', icon: 'visa'}, {name: 'Mastercard', icon: 'mastercard'},
        {name: 'Afterpay', icon: 'afterpay'}, {name: 'Apple Pay', icon: 'apple-pay'},
        {name: 'Google Pay', icon: 'google-pay'}].map(method => <li key={method.icon}><PaymentLogo {...method}/></li>)}
  </ul>{eligible ? <p className="mt-3 text-center text-sm leading-6 text-steel">Now accepting Afterpay<br/>
    Pay in 4 interest-free payments of {cents % 4 ? 'approximately ' : ''}NZ${(cents / 400).toFixed(2)}
  </p> : null}</div>;
}

function PaymentLogo({name, icon}: {name: string; icon: string}) {
  return <Image src={`/payment-icons/${icon}.svg`} alt={name} width={72} height={48}
    unoptimized className="h-10 w-[72px] rounded bg-white object-contain"/>;
}
