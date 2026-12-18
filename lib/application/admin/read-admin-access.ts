import {createAdminAccessContext,type AdminAccessRepository,type AdminAccessResult} from '@/lib/domain/admin';
export function makeCheckAdminAccess(repository:AdminAccessRepository){
  return async():Promise<AdminAccessResult>=>{
    try{
      const user=await repository.currentUser();
      return createAdminAccessContext(user??{},repository.allowlist());
    }catch{return {ok:false,error:{reason:'infrastructure'}};}
  };
}
