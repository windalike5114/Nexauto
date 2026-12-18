import type { AttemptIdentity, CheckoutAttempt, CheckoutDraft, CheckoutPayment } from './entity';
export type CheckoutAttemptRepository = {
    find(identity: AttemptIdentity): Promise<CheckoutAttempt | null>;
    prepare(identity: AttemptIdentity, draft: CheckoutDraft): Promise<CheckoutAttempt>;
    finish(identity: AttemptIdentity, orderId: string, payment: CheckoutPayment): Promise<void>;
};
