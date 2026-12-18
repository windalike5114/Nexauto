import type { Result } from '@/src/domain/result';
import type { SavedCheckout, SavedDeliveryChange, SavedDeliveryError } from '@/src/domain/saved-checkout';
import { isSameOrigin, privateJson, readJsonBody } from '../http';
import { savedCheckoutPrivateHeaders, savedCheckoutToken } from './entry';
import { savedCheckoutSummarySchema, savedDeliveryChangeSchema } from './contracts';
type Save = (token: string, change: SavedDeliveryChange) => Promise<Result<SavedCheckout, SavedDeliveryError>>;

export function makeSavedDeliveryPost(save: Save) {
  return async (request: Request) => {
    if (!isSameOrigin(request) || request.headers.get('origin') !== new URL(request.url).origin) return privateJson({ error: 'Cross-site changes are not allowed.' }, 403);
    const token = savedCheckoutToken(request.headers.get('cookie'));
    const body = await readJsonBody(request, 8192);
    const input = savedDeliveryChangeSchema.safeParse(body.ok ? body.value : null);
    if (!token || !input.success) return privateJson({ error: 'Please check your delivery details.' }, 400);
    const result = await save(token, input.data);
    if (!result.ok && result.error === 'SAVED_SHIPPING_CHANGED') return privateJson({error:'This address changes the shipping charge. Return to your cart and check out again to review the new total.'},409);
    if (!result.ok) return privateJson({ error: result.error === 'SAVED_CHECKOUT_CHANGED'
      ? 'These details have changed. Refresh the page before saving again.'
      : 'Your checkout cannot be updated right now. Refresh the page to check its payment status.' }, result.error === 'SAVED_CHECKOUT_CHANGED' ? 409 : 503);
    const saved = result.value;
    const summary = savedCheckoutSummarySchema.parse({ orderId: saved.order.orderId, email: saved.order.email,
      shippingAddress: saved.order.shippingAddress, deliveryRevision: saved.order.deliveryRevision,
      items: saved.checkout.items, totalMinor: saved.checkout.totalMinor });
    return Response.json({ order: summary }, { headers: savedCheckoutPrivateHeaders });
  };
}
