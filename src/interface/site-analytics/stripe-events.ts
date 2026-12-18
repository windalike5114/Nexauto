import {z} from 'zod';
import type {StripeWebhookEventCommand} from '@/lib/domain/webhooks';
import type {CheckoutEvent} from '../../domain/site-analytics';

const paymentEvent = z.object({
  livemode: z.literal(true),
  metadata: z.object({order_id: z.uuid()}),
  payment_status: z.string().optional(),
  last_payment_error: z.object({code: z.string().nullable().optional(), decline_code: z.string().nullable().optional()}).nullable().optional(),
});

function paymentResult(type: string, paid: boolean): CheckoutEvent['name'] | null {
  switch (type) {
    case 'checkout.session.completed': return paid ? 'payment_succeeded' : 'payment_processing';
    case 'checkout.session.async_payment_succeeded': return paid ? 'payment_succeeded' : null;
    case 'payment_intent.payment_failed':
    case 'checkout.session.async_payment_failed': return 'payment_failed';
    case 'checkout.session.expired': return 'payment_expired';
    default: return null;
  }
}

function paymentReason(code?: string | null, decline?: string | null) {
  if (decline === 'insufficient_funds') return 'insufficient_funds';
  if (code === 'authentication_required' || code === 'payment_intent_authentication_failure') return 'authentication_failed';
  if (code === 'card_declined') return 'card_declined';
  if (code === 'expired_card') return 'expired_card';
  if (code === 'processing_error') return 'processing_error';
  return 'provider_failure';
}

export function stripeAnalyticsEvent(command: StripeWebhookEventCommand): CheckoutEvent | null {
  const object = paymentEvent.safeParse(command.data.object);
  if (!object.success) return null;
  const name = paymentResult(command.type, object.data.payment_status === 'paid');
  if (!name) return null;
  return {
    id: `stripe:${command.id}`, orderId: object.data.metadata.order_id, visitId: null, name,
    reason: name === 'payment_failed'
      ? paymentReason(object.data.last_payment_error?.code, object.data.last_payment_error?.decline_code) : null,
    ...(command.created ? {occurredAt: new Date(command.created * 1000).toISOString()} : {}),
  };
}
