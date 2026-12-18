import {z} from 'zod';
import type {CustomerOrderDocuments} from '../../domain/account-orders';
import type {Result} from '../../domain/result';
import {customerOrderDocumentsSchema} from './schema';
const reply=z.object({ok:z.literal(true),data:customerOrderDocumentsSchema});
export async function requestCustomerOrderDocuments(id:string,userId:string,context:{signal?:AbortSignal;transport?:typeof fetch}={}):Promise<Result<CustomerOrderDocuments,{message:string}>>{
  const message='Could not retrieve the invoice or receipt from Stripe. Please retry.';
  if(!z.string().uuid().safeParse(id).success||!z.string().uuid().safeParse(userId).success)return {ok:false,error:{message}};
  try{
    const response=await(context.transport??fetch)(`/api/account/orders/${encodeURIComponent(id)}/documents`,{
      credentials:'same-origin',cache:'no-store',headers:{'X-Account-User':userId},signal:context.signal,
    });
    const parsed=reply.safeParse(await response.json());
    if(response.ok&&parsed.success)return {ok:true,value:parsed.data.data};
    if(response.status===401||response.status===409)return {ok:false,error:{message:'Your signed-in account changed. Refresh your account and retry.'}};
  }catch{/* Provider and network errors never expose document links or credentials. */}
  return {ok:false,error:{message}};
}
