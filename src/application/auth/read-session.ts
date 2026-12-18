import type {AuthSession,AuthSessionRepository,AuthError} from '../../domain/auth';
import type {Result} from '../../domain/result';

export function makeReadAuthSession(repository:AuthSessionRepository){
  return async():Promise<Result<AuthSession|null,AuthError>>=>{
    try{return {ok:true,value:await repository.current()};}
    catch{return {ok:false,error:{code:'AUTH_UNAVAILABLE'}};}
  };
}
