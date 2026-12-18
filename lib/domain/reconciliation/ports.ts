
export type ReconciliationOrder = {
  id: string;
  status: string;
  subtotal: number;
  currency: string;
  stripeSessionId: string | null;
  stripePaymentIntentId: string | null;
};

export type ReconciliationStripeSession = {
  id: string;
  status: string | null;
  paymentStatus: string | null;
  amountTotalMinor: number | null;
  currency: string | null;
  paymentIntentId: string | null;
};

export type PaymentReconciliationRepository = {
  findOrder(input: { orderId?: string; stripeSessionId?: string }): Promise<ReconciliationOrder | null>;
  retrieveStripeSession(stripeSessionId: string): Promise<ReconciliationStripeSession | null>;
};
