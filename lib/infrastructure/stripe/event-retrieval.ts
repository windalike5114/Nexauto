import Stripe from "stripe";
import type {StripeWebhookEventCommand} from '@/lib/domain/webhooks';
import {verifiedEventSchema} from './webhook-decoder';

export function createStripeEventRetrieval(stripe: Stripe) {
  return {
    async retrieveEvent(stripeEventId: string): Promise<StripeWebhookEventCommand | null> {
      const event = await stripe.events.retrieve(stripeEventId);
      return verifiedEventSchema.parse({
        id: event.id,
        type: event.type,
        created: event.created,
        data: {
          object: event.data.object
        }
      });
    }
  };
}
