import {AdminOrderDetailInvalidIdError,AdminOrderDetailNotFoundError,AdminOrderDetailCriticalError,
 type AdminAccessContext,type AdminOrderDetailRepository,type LoadedAdminOrderDetail} from '@/lib/domain/admin';
import {isLooseUuid} from '@/lib/domain/shared';
import type {Result} from '@/src/domain/result';
export async function getAdminOrderDetail(id:string,access:AdminAccessContext,repository:AdminOrderDetailRepository):Promise<Result<LoadedAdminOrderDetail,AdminOrderDetailInvalidIdError|AdminOrderDetailNotFoundError|AdminOrderDetailCriticalError>>{
 if(!isLooseUuid(id))return {ok:false,error:new AdminOrderDetailInvalidIdError()};
 try{
  const data=await repository.loadOrderDetail(id,access);
  if(!data.order||!['paid','refunded'].includes(data.order.status))return {ok:false,error:new AdminOrderDetailNotFoundError()};
  return {ok:true,value:{...data,order:data.order}};
 }catch{return {ok:false,error:new AdminOrderDetailCriticalError()};}
}
