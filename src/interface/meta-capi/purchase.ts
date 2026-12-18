import {z} from 'zod';
import type {StripeWebhookEventCommand} from '@/lib/domain/webhooks';

const session = z.object({
  id: z.string().regex(/^cs_live_[A-Za-z0-9]+$/), livemode: z.literal(true),
  object: z.literal('checkout.session'), status: z.literal('complete'),
  payment_status: z.literal('paid'), currency: z.literal('nzd'),
  amount_total: z.number().int().nonnegative().max(100000000),
  metadata: z.object({order_id: z.uuid()}),
});

export function capiPaidSession(command: StripeWebhookEventCommand) {
  if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(command.type)) return null;
  const parsed = session.safeParse(command.data.object);
  if (!parsed.success || !command.created) return null;
  return {sessionId: parsed.data.id, orderId: parsed.data.metadata.order_id,
    amount: parsed.data.amount_total / 100, time: command.created};
}
