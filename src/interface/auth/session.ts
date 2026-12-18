import {z} from 'zod';
import type {AuthError,AuthSession} from '../../domain/auth';
import type {Result} from '../../domain/result';
import {isSameOrigin,privateJson,withRequestDeadline} from '../http';

const sessionSchema=z.object({id:z.string().uuid(),email:z.email().nullable(),name:z.string().nullable(),emailVerified:z.boolean()});
const responseSchema=z.object({session:sessionSchema.nullable()});
export function makeAuthSessionGet(read:()=>Promise<Result<AuthSession|null,AuthError>>){
  return async(request:Request)=>{
    if(!isSameOrigin(request))return privateJson({error:'Cross-site authentication is not allowed.'},403);
    const result=await read();
    return result.ok?privateJson({session:result.value?sessionSchema.parse(result.value):null}):privateJson({error:'Could not check your sign-in status.'},503);
  };
}
export async function requestAuthSession(transport:typeof fetch=fetch):Promise<Result<AuthSession|null,{message:string}>>{
  try{
    return await withRequestDeadline(async signal=>{
      const response=await transport('/api/auth/session',{credentials:'same-origin',cache:'no-store',signal});
      const parsed=responseSchema.safeParse(await response.json());
      if(!response.ok||!parsed.success)throw new Error('Invalid session response');
      return {ok:true,value:parsed.data.session};
    },8000);
  }catch{return {ok:false,error:{message:'Could not check your sign-in status. Please retry.'}};}
}
