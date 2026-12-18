import type {CheckoutPaymentSession} from '@/lib/domain/checkout';
import type {Result} from '@/src/domain/result';

/** Only a fresh server-side payment-provider response may confirm payment. */
export async function verifyCheckoutPayment<T extends CheckoutPaymentSession>(
  sessionId: unknown,
  retrieveSession: (sessionId: string) => Promise<T>
): Promise<Result<T|null,{code:'PAYMENT_VERIFICATION_UNAVAILABLE'}>> {
  if (typeof sessionId !== "string" || !/^cs_(?:live|test)_[A-Za-z0-9]{1,240}$/.test(sessionId)) return {ok:true,value:null};

  try {
    const session = await retrieveSession(sessionId);
    return {ok:true,value:session.id === sessionId && session.status === "complete" && session.payment_status === "paid"
      ? session
      : null};
  } catch {
    return {ok:false,error:{code:'PAYMENT_VERIFICATION_UNAVAILABLE'}};
  }
}
