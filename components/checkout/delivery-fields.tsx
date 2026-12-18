'use client';
import {Loader2} from 'lucide-react';
import {MAX_DELIVERY_NOTES_LENGTH} from '@/src/domain/checkout';
import {trackSiteEvent} from '@/src/interface/site-analytics';
import type {DeliveryModel} from './use-delivery';
import {CheckoutAddressFields} from './address-fields';
import {CheckoutStep} from './step';
import {deliveryProgress, type ProgressModel} from './use-progress';
import {DeliverySignature} from '../delivery-preferences';

export function DeliveryFields({delivery, flow, busy}: {delivery: DeliveryModel; flow: ProgressModel; busy: boolean}) {
  const resolving=delivery.shipping.details.loading||delivery.billing.details.loading;
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy||resolving) return;
    if (await flow.save(deliveryProgress(delivery))) flow.setStep(3);
  }
  const summary = [delivery.address.recipientName, delivery.address.line1, delivery.address.city, delivery.address.postcode].filter(Boolean).join(', ');
  return <CheckoutStep number={2} title="Delivery" active={flow.step === 2} complete={Boolean(flow.progress?.delivery) || delivery.hasSavedPayment}
    summary={flow.progress?.delivery || delivery.hasSavedPayment ? summary : undefined} disabled={busy} edit={() => flow.setStep(2)}>
    <form onSubmit={submit} onInvalid={recordInvalidDelivery}>
      <fieldset disabled={busy||resolving} className="min-w-0 space-y-6">
        <CheckoutAddressFields kind="shipping" model={delivery.shipping}/>
        <BillingFields delivery={delivery}/>
        <DeliverySignature value={delivery.address.signatureRequired} change={signatureRequired=>delivery.shipping.changePreferences({signatureRequired})}/>
        <DeliveryNotes delivery={delivery}/>
        <button type="submit" className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-signal px-6 font-bold text-white hover:bg-ink disabled:opacity-50 sm:w-auto">
          {flow.saving ? <Loader2 aria-hidden className="h-4 w-4 animate-spin"/> : null}Continue to payment
        </button>
      </fieldset>
    </form>
  </CheckoutStep>;
}

function BillingFields({delivery}: {delivery: DeliveryModel}) {
  return <div className="space-y-6 border-t border-black/10 pt-6">
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium text-ink">
      <input type="checkbox" checked={!delivery.hasDifferentBillingAddress} onChange={event => delivery.changeBillingAddress(!event.target.checked)}
        aria-controls="checkout-billing-address" aria-expanded={delivery.hasDifferentBillingAddress} className="h-4 w-4 shrink-0 accent-ink"/>
      <span>Billing address is the same as delivery</span>
    </label>
    {delivery.hasDifferentBillingAddress ? <CheckoutAddressFields kind="billing" model={delivery.billing}/> : null}
  </div>;
}

function DeliveryNotes({delivery}: {delivery: DeliveryModel}) {
  return <label htmlFor="checkout-delivery-notes" className="block text-sm font-semibold text-ink">Delivery instructions (optional)
    <textarea id="checkout-delivery-notes" name="deliveryNotes" rows={2} maxLength={MAX_DELIVERY_NOTES_LENGTH} value={delivery.deliveryNotes} onChange={event => delivery.setDeliveryNotes(event.target.value)}
      placeholder="Gate code, safe place or delivery instructions" className="mt-2 w-full resize-y rounded-lg border border-zinc-300 px-3 py-3 text-base font-normal outline-none focus:border-ink focus:ring-2 focus:ring-ink/10"/>
  </label>;
}

function recordInvalidDelivery(event: React.FormEvent<HTMLFormElement>) {
  if (event.target === event.currentTarget.querySelector(':invalid')) trackSiteEvent('address_invalid');
}
