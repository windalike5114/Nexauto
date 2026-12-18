'use client';
import Link from 'next/link';
import {Loader2} from 'lucide-react';
import {CheckoutField} from './checkout-field';
import {CheckoutStep} from './step';
import type {DeliveryModel} from './use-delivery';
import type {ProgressModel} from './use-progress';

export function ContactStep({delivery, flow, busy}: {delivery: DeliveryModel; flow: ProgressModel; busy: boolean}) {
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (await flow.save(flow.progress?.delivery ?? null)) flow.setStep(2);
  }
  return <CheckoutStep number={1} title="Contact information" active={flow.step === 1} complete={Boolean(flow.progress) || delivery.hasSavedPayment}
    summary={delivery.email} disabled={busy} edit={() => flow.setStep(1)}>
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="min-w-0 space-y-5">
        <CheckoutField id="email" label="Email address" type="email" value={delivery.email} change={delivery.setEmail} autoComplete="email" required maxLength={254}/>
        <p className="text-sm text-steel">Your details are saved as you continue. <Link href="/privacy" className="underline underline-offset-4">Privacy policy</Link></p>
        <button type="submit" className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-signal px-6 font-bold text-white hover:bg-ink disabled:opacity-50 sm:w-auto">
          {flow.saving ? <Loader2 aria-hidden className="h-4 w-4 animate-spin"/> : null}Continue to delivery
        </button>
      </fieldset>
    </form>
  </CheckoutStep>;
}
