import {accountFailure,normalizeClaimEmail,type AccountOwner,type AccountOwnerRepository,type AccountFailure} from '../../domain/account';
import type {Result} from '../../domain/result';
export function makeAccountOwner(repository:AccountOwnerRepository) {
  return async(expectedUserId?:string):Promise<Result<AccountOwner,AccountFailure>>=>{
    try{
      const user=await repository.user();
      if(!user)return {ok:false,error:{code:'ACCOUNT_UNAUTHENTICATED'}};
      if(expectedUserId&&expectedUserId!==user.id)return {ok:false,error:{code:'ACCOUNT_CHANGED'}};
      if(!user.email||!user.emailVerified)return {ok:false,error:{code:'ACCOUNT_EMAIL_UNVERIFIED'}};
      const profile=await repository.profile(user);
      if(profile.authUserId!==user.id||normalizeClaimEmail(profile.email)!==normalizeClaimEmail(user.email))return {ok:false,error:{code:'ORDER_CLAIM_EMAIL_MISMATCH'}};
      return {ok:true,value:{user:{...user,email:user.email},profile,context:{authUserId:user.id,customerProfileId:profile.id}}};
    }catch(error){return {ok:false,error:accountFailure(error)};}
  };
}
