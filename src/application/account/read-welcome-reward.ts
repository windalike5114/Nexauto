import type {AccountFailure,WelcomeReward,WelcomeRewardRepository} from '../../domain/account';
import type {Result} from '../../domain/result';
import {welcomeRegistrationAllowed,welcomeCouponEnabled} from '../../domain/campaign';
import {executeAccount} from './execute';

export function readWelcomeReward(repository:WelcomeRewardRepository):Promise<Result<WelcomeReward,AccountFailure>> {
  return executeAccount(async()=>{
    const user=await repository.user();
    if(!user)return {userId:null,email:null,status:'guest'};
    if(!welcomeCouponEnabled() || !user.email || !user.emailVerified || !welcomeRegistrationAllowed(user.registeredAt))return {userId:user.id,email:user.email,status:'unavailable'};
    return {userId:user.id,email:user.email,status:await repository.used(user.email)?'used':'available'};
  });
}
