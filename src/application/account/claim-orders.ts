import {isUsableClaimEmail,type OrderClaimContext,type OrderClaimResult,type CustomerOrderClaimRepository,type AccountFailure} from '../../domain/account';
import type {Result} from '../../domain/result';
import {executeAccount} from './execute';
export async function claimCustomerOrdersForAccount(context:OrderClaimContext,repository:CustomerOrderClaimRepository):Promise<Result<OrderClaimResult,AccountFailure>>{
  if(!context.emailVerified||!isUsableClaimEmail(context.verifiedEmail))return {ok:false,error:{code:'ORDER_CLAIM_EMAIL_NOT_VERIFIED'}};
  return executeAccount(()=>repository.claimVerifiedEmailOrders(context));
}
