import type {CheckoutCompletionRepository,CheckoutCompletionState} from '@/lib/domain/checkout';
import type {Result} from '@/src/domain/result';
import {verifyCheckoutPayment} from './verify-checkout-payment';
export function makeReadCheckoutCompletion(repository:CheckoutCompletionRepository){
  return async(sessionId:unknown):Promise<Result<CheckoutCompletionState,{code:'CHECKOUT_COMPLETION_UNAVAILABLE'}>>=>{
    const [verified,signedIn]=await Promise.all([verifyCheckoutPayment(sessionId,repository.payment),repository.signedIn().catch(()=>false)]);
    const session=verified.ok?verified.value:null;
    const order=session?await repository.order(session.id).catch(()=>null):null;
    return {ok:true,value:{session,order,signedIn,paymentConfirmed:session!==null}};
  };
}
