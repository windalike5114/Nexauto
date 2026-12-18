export type AttemptIdentity = {
    subjectHash: string;
    requestKey: string;
    requestHash: string;
};
export type CheckoutDraft = {
    orderJson: string;
    itemsJson: string;
    vehicleJson: string | null;
    paymentJson: string;
};
export type CheckoutAttempt = {
    orderId: string;
    orderNumber: string | null;
    paymentJson: string;
    createdAt: number;
    sessionId: string | null;
    checkoutUrl: string | null;
};
export type CheckoutPayment = {
    sessionId: string;
    checkoutUrl: string;
};
