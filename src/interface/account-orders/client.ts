import {z} from 'zod';
import type {CustomerOrderDetail} from '../../domain/account-orders';
import type {Result} from '../../domain/result';
import {customerOrderSchema} from './schema';

const reply=z.object({ok:z.literal(true),data:customerOrderSchema});
export async function requestCustomerOrder(id:string,userId:string,context:{signal?:AbortSignal;transport?:typeof fetch}={}):Promise<Result<CustomerOrderDetail,{message:string}>>{
  const failure={ok:false,error:{message:'Could not load this order. Refresh your account and retry.'}};
  if(!z.string().uuid().safeParse(id).success||!z.string().uuid().safeParse(userId).success)return {ok:false,error:failure.error};
  try{
    const response=await(context.transport??fetch)(`/api/account/orders/${encodeURIComponent(id)}`,{
      credentials:'same-origin',cache:'no-store',headers:{'X-Account-User':userId},signal:context.signal,
    });
    const parsed=reply.safeParse(await response.json());
    if(response.ok&&parsed.success&&parsed.data.data.id===id)return {ok:true,value:parsed.data.data};
    if(response.status===404)return {ok:false,error:{message:'This order is no longer available in your account.'}};
    if(response.status===401||response.status===409)return {ok:false,error:{message:'Your signed-in account changed. Refresh your account and retry.'}};
  }catch{/* Failed requests never populate customer order details. */}
  return {ok:false,error:failure.error};
}
