import Stripe from "stripe";
import type {StripeWebhookEventCommand} from '@/lib/domain/webhooks';
import {verifiedEventSchema} from './webhook-decoder';

export function constructStripeWebhookEvent(stripe: Stripe, rawBody: string, signature: string, webhookSecret: string): StripeWebhookEventCommand {
  const event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  return verifiedEventSchema.parse({
    id: event.id,
    type: event.type,
    created: event.created,
    data: {
      object: event.data.object
    }
  });
}
