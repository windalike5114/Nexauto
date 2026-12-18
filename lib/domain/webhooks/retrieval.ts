import type {StripeWebhookEventCommand} from './command';
export type StripeEventRetrieval = {
  retrieveEvent(stripeEventId: string): Promise<StripeWebhookEventCommand | null>;
};

export type StripeWebhookRecoveryRepository = {
  canRetryWebhookEvent(stripeEventId: string): Promise<{ ok: boolean; reason?: string }>;
};
