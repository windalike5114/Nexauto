
export type RecoverableWebhookEvent = {
  id: string;
  stripeEventId: string;
  eventType: string;
  status: "failed_retryable" | "processing";
  attemptCount: number;
  lastAttemptedAt: string | null;
  errorSummary: string | null;
};

export type RecoverableWebhookRepository = {
  listRecoverableWebhookEvents(input: { limit: number }): Promise<RecoverableWebhookEvent[]>;
};
