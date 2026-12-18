import type { z } from 'zod';
import type { Result } from '../../domain/result';
import { responseError } from '../http';
import { addressListSchema,addressReplySchema,addressDeleteSchema,addressImportSchema,type LegacyAddress,type AccountAddress } from './schemas';

export type AddressRequestContext={userId:string;transport?:typeof fetch};
async function request<T>(url:string,method:string,schema:z.ZodType<T>,body?:unknown,context?:AddressRequestContext):Promise<Result<T,{message:string}>> {
  try {
    const transport=context?.transport??fetch;
    const response = await transport(url,{method,credentials:'same-origin',cache:'no-store',
      headers:{...(context?{'X-Account-User':context.userId}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},
      ...(body===undefined?{}:{body:JSON.stringify(body)})});
    const value:unknown = await response.json();
    if (!response.ok) return {ok:false,error:{message:responseError(value,'Address request could not be completed.')}};
    const parsed = schema.safeParse(value);
    if (parsed.success) return {ok:true,value:parsed.data};
  } catch { /* Never use an unvalidated response as an address record. */ }
  return {ok:false,error:{message:'Address request could not be completed. Please retry.'}};
}
export const readAccountAddresses = (context?:AddressRequestContext) => request('/api/account/addresses','GET',addressListSchema,undefined,context);
export const saveAccountAddress = (id:string|null,body:unknown,context?:AddressRequestContext) => request('/api/account/addresses'+(id?'/'+encodeURIComponent(id):''),id?'PATCH':'POST',addressReplySchema,body,context);
export const deleteAccountAddress = (id:string,context?:AddressRequestContext) => request('/api/account/addresses/'+encodeURIComponent(id),'DELETE',addressDeleteSchema,undefined,context);
export const defaultAccountAddress = (id:string,context?:AddressRequestContext) => request('/api/account/addresses/'+encodeURIComponent(id)+'/default','POST',addressReplySchema,undefined,context);
export async function importAccountAddresses(addresses:LegacyAddress[],context?:AddressRequestContext) {
  let total:{addresses:AccountAddress[];imported:number;skipped:number;invalid:number}={addresses:[],imported:0,skipped:0,invalid:0};
  for(let offset=0;offset<addresses.length;offset+=25){
    const result=await request('/api/account/addresses/import','POST',addressImportSchema,{addresses:addresses.slice(offset,offset+25)},context);
    if(!result.ok)return result;
    total={addresses:result.value.addresses,imported:total.imported+result.value.imported,skipped:total.skipped+result.value.skipped,invalid:total.invalid+result.value.invalid};
  }
  return {ok:true,value:total} satisfies Result<typeof total,{message:string}>;
}
