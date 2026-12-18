import { z } from 'zod';
import type { Result } from '@/src/domain/result';
import type { SavedCheckout } from '@/src/domain/saved-checkout';
import { isSameOrigin, privateJson, readTextBody } from '../http';
import { savedCheckoutToken, savedCheckoutPrivateHeaders as privateHeaders } from './entry';
import type { SavedCheckoutSummary } from './contracts';
export { makeSavedCheckoutEntry, savedCheckoutCookie, savedCheckoutToken } from './entry';
export { makeSavedDeliveryPost } from './save-delivery';
export { requestSaveDelivery } from './client';
export type { SavedCheckoutSummary } from './contracts';
type Read = (token: string) => Promise<Result<SavedCheckout | null, 'SAVED_CHECKOUT_UNAVAILABLE'>>;

export function savedCheckoutSummary(saved: SavedCheckout): SavedCheckoutSummary {
  return { orderId: saved.order.orderId, email: saved.order.email, shippingAddress: saved.order.shippingAddress,
    items: saved.checkout.items, totalMinor: saved.checkout.totalMinor, deliveryRevision: saved.order.deliveryRevision };
}

export function makeSavedCheckoutPay(read: Read) {
  return async (request: Request) => {
    if (!isSameOrigin(request) || request.headers.get('origin') !== new URL(request.url).origin) return privateJson({ error: 'Cross-site payment is not allowed.' }, 403);
    const token = savedCheckoutToken(request.headers.get('cookie'));
    const body = await readTextBody(request, 1024);
    if (!token || !body.ok) return privateJson({ error: 'This saved checkout is unavailable.' }, 400);
    const params = new URLSearchParams(body.value);
    const input = z.object({ order: z.uuid(), revision: z.string().regex(/^\d{1,10}$/).transform(Number) }).strict().safeParse(Object.fromEntries(params));
    if (!input.success || params.size !== 2) return privateJson({ error: 'Invalid order reference.' }, 400);
    const result = await read(token);
    if (!result.ok || !result.value) return new Response(null, { status: 303,
      headers: { ...privateHeaders, Location: new URL('/checkout/saved', request.url).href } });
    if (result.value.order.orderId !== input.data.order || result.value.order.deliveryRevision !== input.data.revision) {
      return privateJson({ error: 'Your saved checkout has changed. Refresh this page before continuing.' }, 409);
    }
    return new Response(null, { status: 303, headers: { ...privateHeaders, Location: result.value.checkout.checkoutUrl } });
  };
}
