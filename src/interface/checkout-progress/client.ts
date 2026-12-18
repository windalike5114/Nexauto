import {z} from 'zod';
import type {CheckoutProgress, CheckoutProgressSave} from '../../domain/checkout-progress';
import type {Result} from '../../domain/result';
import {responseError, withRequestDeadline} from '../http';
import {progressSchema} from './schema';

export async function requestCheckoutProgress(input?: CheckoutProgressSave, transport: typeof fetch = fetch):
Promise<Result<CheckoutProgress | null, {message: string}>> {
  try {
    return await withRequestDeadline(async signal => {
      const response = await transport('/api/checkout/progress', {method: input ? 'POST' : 'GET',
        cache: 'no-store', credentials: 'same-origin', signal,
        ...(input ? {headers: {'Content-Type': 'application/json'}, body: JSON.stringify(input)} : {})});
      const body: unknown = await response.json();
      const parsed = z.object({progress: progressSchema.nullable()}).safeParse(body);
      if (response.ok && parsed.success && (!input || parsed.data.progress)) return {ok: true, value: parsed.data.progress};
      return {ok: false, error: {message: responseError(body, 'Your details could not be saved. Please try again.')}};
    }, 10000);
  } catch { return {ok: false, error: {message: 'Checkout could not connect. Please try again.'}}; }
}
