import type {AccountOwner,AccountReadRepository,CustomerOrderClaimRepository,AccountSnapshot,AccountFailure} from '../../domain/account';
import type {Result} from '../../domain/result';
import {executeAccount} from './execute';
import {claimCustomerOrdersForAccount} from './claim-orders';
import {pricingRules} from '@/lib/domain/pricing';
import {welcomeRegistrationAllowed,welcomeCouponEnabled} from '../../domain/campaign';

export function readAccountSnapshot(owner:AccountOwner,repository:AccountReadRepository,claims:CustomerOrderClaimRepository):Promise<Result<AccountSnapshot,AccountFailure>>{
  return executeAccount(async()=>{
    const claim=await claimCustomerOrdersForAccount({authUserId:owner.user.id,verifiedEmail:owner.user.email,emailVerified:owner.user.emailVerified},claims);
    const eligible=welcomeCouponEnabled()&&welcomeRegistrationAllowed(owner.user.registeredAt);
    const [vehicles,orders,used]=await Promise.all([repository.vehicles(owner.profile.id),repository.orders(owner.profile.id,owner.user.email),eligible?repository.welcomeUsed(owner.user.email):false]);
    return {owner,vehicles,orders,claim,welcomeReward:{percentOff:pricingRules.welcomeReward.percentOff,status:!eligible?'unavailable':used?'used':'available'}};
  });
}
