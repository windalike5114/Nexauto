import {AdminCustomerDetailInvalidIdError,AdminCustomerDetailNotFoundError,AdminQueryUnavailableError,
 type AdminAccessContext,type AdminCustomerDetailRepository,type LoadedAdminCustomerDetail} from '@/lib/domain/admin';
import {isLooseUuid} from '@/lib/domain/shared';
import type {Result} from '@/src/domain/result';
export async function getAdminCustomerDetail(id:string,access:AdminAccessContext,repository:AdminCustomerDetailRepository):Promise<Result<LoadedAdminCustomerDetail,AdminCustomerDetailInvalidIdError|AdminCustomerDetailNotFoundError|AdminQueryUnavailableError>>{
 if(!isLooseUuid(id))return {ok:false,error:new AdminCustomerDetailInvalidIdError()};
 try{
  const data=await repository.loadCustomerDetail(id,access);
  return data.profile?{ok:true,value:{...data,profile:data.profile}}:{ok:false,error:new AdminCustomerDetailNotFoundError()};
 }catch{return {ok:false,error:new AdminQueryUnavailableError()};}
}
