'use client';
import type { SavedCheckoutSummary } from '@/src/interface/saved-checkout';
import { SavedCheckoutLayout } from './layout';
import { SavedDeliveryCard } from './delivery-card';
import { useSavedCheckout } from './use-saved-checkout';
export { SavedCheckoutLayout } from './layout';
export { SavedDeliveryEditor } from './delivery-editor';

export function SavedCheckoutPanel({ order }: { order: SavedCheckoutSummary }) {
  const model = useSavedCheckout(order);
  return <SavedCheckoutLayout order={model.order} paymentDisabled={model.editing || model.pending}>
    <SavedDeliveryCard model={model} />
  </SavedCheckoutLayout>;
}

export function SavedCheckoutUnavailable({ support, temporary = false }: { support: string; temporary?: boolean }) {
  return <main className="mx-auto max-w-2xl px-5 py-16">
    <h1 className="text-3xl font-bold">{temporary ? 'Your checkout is temporarily unavailable' : 'This saved checkout is no longer available'}</h1>
    <p className="mt-5 text-steel">{temporary ? 'Please try again shortly.' : 'The link may have expired, or your payment may already be complete.'}</p>
    <p className="mt-4 text-steel">If you need a hand, <a className="font-semibold text-signal underline" href={`mailto:${support}`}>contact us</a> and we’ll help you check.</p>
  </main>;
}
