import { reusableCheckout, checkoutError, type AttemptIdentity, type CheckoutAttemptRepository, type CheckoutDraft, type CheckoutPayment, type CheckoutError, } from '../../domain/checkout';
import type { Result } from '../../domain/result';
type CheckoutCompletion = CheckoutPayment & {
    orderId: string;
    orderNumber: string | null;
};
type Dependencies = {
    repository: CheckoutAttemptRepository;
    pay: (paymentJson: string, orderId: string, orderNumber: string | null, expiresAt: number) => Promise<CheckoutPayment>;
    now: () => number;
};
export function makeDurableCheckout(deps: Dependencies) {
    return async (identity: AttemptIdentity, prepare: () => Promise<CheckoutDraft>): Promise<Result<CheckoutCompletion, CheckoutError>> => {
        try {
            const existing = await deps.repository.find(identity);
            const attempt = existing ?? await deps.repository.prepare(identity, await prepare());
            if (!reusableCheckout(attempt, deps.now())) {
                return { ok: false, error: { code: 'CHECKOUT_RECOVERY_REQUIRED' } };
            }
            if (attempt.sessionId && attempt.checkoutUrl) {
                return { ok: true, value: {
                        orderId: attempt.orderId, orderNumber: attempt.orderNumber,
                        sessionId: attempt.sessionId, checkoutUrl: attempt.checkoutUrl,
                    } };
            }
            const expiresAt = Math.floor(attempt.createdAt / 1000) + 24 * 60 * 60;
            const payment = await deps.pay(attempt.paymentJson, attempt.orderId, attempt.orderNumber, expiresAt);
            await deps.repository.finish(identity, attempt.orderId, payment);
            return { ok: true, value: { orderId: attempt.orderId, orderNumber: attempt.orderNumber, ...payment } };
        }
        catch (error) {
            return { ok: false, error: checkoutError(error) };
        }
    };
}
