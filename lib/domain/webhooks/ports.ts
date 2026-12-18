import type {FinalisedOrder} from '@/lib/domain/orders';
export type WebhookEventClaim = {
  claimStatus: "claimed" | "already_processed" | "already_processing" | "terminal" | "not_claimed";
  eventId: string;
  currentStatus: string;
};

export type StripeWebhookEventRepository = {
  claimEvent(input: {
    stripeEventId: string;
    eventType: string;
    stripeSessionId?: string | null;
    stripePaymentIntentId?: string | null;
    processingLeaseMinutes: number;
  }): Promise<WebhookEventClaim>;
  completeEvent(input: {
    stripeEventId: string;
    status: "processed" | "processed_deferred" | "failed_retryable" | "failed_terminal";
    relatedOrderId?: string | null;
    errorSummary?: string | null;
    retryable: boolean;
  }): Promise<void>;
};

export type OrderFinalisationRepository = {
  findOrderByStripeIdentifiers(input: {
    orderId?: string | null;
    stripeSessionId?: string | null;
    stripePaymentIntentId?: string | null;
  }): Promise<import("@/lib/domain/orders").FinalisableOrder | null>;
  finalisePaidOrder(input: import("@/lib/domain/orders").OrderFinalisationInput): Promise<FinalisedOrder>;
  markCheckoutExpired(input: { orderId: string; stripeSessionId: string }): Promise<void>;
  markPaymentFailed(input: { orderId?: string | null; stripeSessionId?: string | null; stripePaymentIntentId?: string | null; reason: string }): Promise<void>;
};

export type CustomerEnrichmentService = {
  enrichFromFinalisedOrder(order: FinalisedOrder): Promise<void>;
};

export type OrderEmailService = {
  sendOrderConfirmation(order: FinalisedOrder): Promise<"sent" | "skipped" | "failed_retryable">;
  sendNewOrderAlert(order: FinalisedOrder): Promise<"sent" | "skipped" | "failed_retryable">;
};

export type StripeWebhookLogger = {
  info(message: string, context?: Record<string, unknown>): void;
  error(message: string, context?: Record<string, unknown>): void;
};

export type StripeWebhookDependencies = {
  decoders:WebhookDecoders;
  inventory?:{refundEvent(input:unknown):Promise<void>};
  events: StripeWebhookEventRepository;
  orders: OrderFinalisationRepository;
  customers: CustomerEnrichmentService;
  emails: OrderEmailService;
  logger?: StripeWebhookLogger;
};
export interface WebhookDecoders {
  session(value:unknown):import('./command').StripeCheckoutSessionLike|null;
  intent(value:unknown):import('./command').StripePaymentIntentLike|null;
  identifiers(value:unknown):{stripeSessionId:string|null;stripePaymentIntentId:string|null};
}
