import type {FinalisedOrder} from '@/lib/domain/orders';
export type RetryableOrderEmail = {
  emailEventId: string;
  dedupeKey: string;
  order: FinalisedOrder;
  attemptCount: number;
};

export type OrderEmailRetryRepository = {
  claimRetryableOrderConfirmation(input: { orderId?: string; emailEventId?: string }): Promise<RetryableOrderEmail | null>;
  markRetrySent(input: { emailEventId: string; resendEmailId?: string | null }): Promise<void>;
  markRetryFailed(input: { emailEventId: string; errorSummary: string; retryable: boolean }): Promise<void>;
};
export interface OrderConfirmationSender {send(claim:RetryableOrderEmail):Promise<void>}
export type EmailRetryOutcome={status:'sent';emailEventId:string};
export interface OrderEmailDelivery {
  confirmation(order:FinalisedOrder,eventId:string|null):Promise<void>;
  alert(order:FinalisedOrder,eventId:string|null):Promise<void>;
}
