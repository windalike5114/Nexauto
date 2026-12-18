import {AdminQueryUnavailableError,adminPendingStaleAfterHours,type AdminAccessContext,type AdminOrderListQuery,type AdminOrderListRepository,type LoadedAdminOrderList} from '@/lib/domain/admin';
import type {Result} from '@/src/domain/result';
export async function listAdminOrders(query:AdminOrderListQuery,context:AdminAccessContext,repository:AdminOrderListRepository,now=Date.now()):Promise<Result<LoadedAdminOrderList,AdminQueryUnavailableError>>{
 try{
  const stalePendingBefore=new Date(now-adminPendingStaleAfterHours*60*60*1000).toISOString();
  const attentionOrderIds=query.needsAttention?await repository.listAttentionOrderIds({stalePendingBefore}):undefined;
  const page=await repository.listOrders({query,context,attentionOrderIds:attentionOrderIds?[...attentionOrderIds]:undefined});
  const summaries=await repository.listPageSummaries(page.rows.map(order=>order.id));
  return {ok:true,value:{query,page,summaries,stalePendingBefore}};
 }catch{return {ok:false,error:new AdminQueryUnavailableError()};}
}
