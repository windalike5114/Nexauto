import {resumableCheckout,type CheckoutResumeRepository,type CheckoutResumeDetails,type CheckoutResumeError} from '../../domain/checkout';
import type {Result} from '../../domain/result';

export function makeReadCheckoutResume(repository: CheckoutResumeRepository, now: () => number) {
  return async (subjectHash: string, requestKey: string): Promise<Result<(CheckoutResumeDetails & {canReuse: boolean}) | null,CheckoutResumeError>> => {
    try {
      const record = await repository.read(subjectHash,requestKey);
      if (!record || !resumableCheckout(record,now())) return {ok:true,value:null};
      if (record.inventoryState === 'review') return {ok:false,error:'CHECKOUT_RECOVERY_REQUIRED'};
      return {ok:true,value:{...record.details,canReuse:record.inventoryState === 'reserved'}};
    } catch { return {ok:false,error:'CHECKOUT_RESUME_UNAVAILABLE'}; }
  };
}
