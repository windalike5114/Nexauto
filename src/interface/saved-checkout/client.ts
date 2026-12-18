import { z } from 'zod';
import type { Result } from '@/src/domain/result';
import { responseError, withRequestDeadline } from '../http';
import { savedCheckoutSummarySchema, savedDeliveryChangeSchema, type SavedCheckoutSummary } from './contracts';

export async function requestSaveDelivery(order: SavedCheckoutSummary, form: FormData, transport: typeof fetch = fetch): Promise<Result<SavedCheckoutSummary, string>> {
  const input = savedDeliveryChangeSchema.safeParse({ orderId: order.orderId, revision: order.deliveryRevision, shippingAddress: {
    recipientName: form.get('recipientName'), phone: form.get('phone'), line1: form.get('line1'), line2: form.get('line2') ?? '',
    suburb: form.get('suburb') ?? '', city: form.get('city'), region: form.get('region') ?? '', postcode: form.get('postcode'),
    country: 'NZ', source: 'manual', deliveryNotes: form.get('deliveryNotes') ?? '',
  } });
  if (!input.success) return { ok: false, error: 'Please check your delivery details and four-digit postcode.' };
  try {
    return await withRequestDeadline(async signal => {
      const response = await transport('/checkout/saved/delivery', { method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input.data), signal });
      const body: unknown = await response.json();
      const parsed = z.object({ order: savedCheckoutSummarySchema }).strict().safeParse(body);
      return response.ok && parsed.success ? { ok: true, value: parsed.data.order }
        : { ok: false, error: responseError(body, 'Could not save your delivery details. Please try again.') };
    }, 10000);
  } catch {
    return { ok: false, error: 'Could not save your delivery details. Please try again.' };
  }
}
