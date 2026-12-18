import {z} from 'zod';
import type {AccountFailure,AccountOwner} from '../../domain/account';
import type {Result} from '../../domain/result';
import {isSameOrigin,privateJson,readJsonBody} from '../http';

export type AccountOwnerReader=(expectedUserId?:string)=>Promise<Result<AccountOwner,AccountFailure>>;
export type IdRoute={params:Promise<{id:string}>};
export const accountResourceId=z.string().uuid();
class InvalidAccountInput extends Error{constructor(readonly status:number,message:string){super(message);}}

export function accountFailureResponse(error:AccountFailure){
  const code=error.code;
  const status=code==='ACCOUNT_CHANGED'?409:code==='ACCOUNT_UNAUTHENTICATED'||code==='ACCOUNT_EMAIL_UNVERIFIED'?401
    :code.endsWith('_NOT_FOUND')||code.endsWith('_OWNERSHIP_FAILED')?404:code.endsWith('_VALIDATION_FAILED')?400:503;
  const message=code==='ACCOUNT_CHANGED'?'Your signed-in account changed. Refresh your account before trying again.'
    :code==='ACCOUNT_EMAIL_UNVERIFIED'?'Please confirm your email before accessing your account.'
    :status===401?'Sign in to manage your account.':status===404?'The requested record was not found.'
    :status===400?'The submitted details are invalid.':'Your account request could not be completed. Please retry.';
  return privateJson({error:message,code},status);
}
export function accountResult<T>(result:Result<T,AccountFailure>,serialize:(value:T)=>unknown,status=200){
  return result.ok?privateJson(serialize(result.value),status):accountFailureResponse(result.error);
}
export async function ownedResource(request:Request,readOwner:AccountOwnerReader,run:(owner:AccountOwner)=>Promise<Response>){
  if(!isSameOrigin(request))return privateJson({error:'Cross-site account requests are not allowed.'},403);
  const expected=z.string().uuid().optional().safeParse(request.headers.get('x-account-user')??undefined);
  if(!expected.success)return privateJson({error:'Account identity is invalid.'},400);
  const owner=await readOwner(expected.data);
  if(!owner.ok)return accountFailureResponse(owner.error);
  try{return await run(owner.value);}
  catch(error){
    if(error instanceof InvalidAccountInput)return privateJson({error:error.message},error.status);
    if(error instanceof z.ZodError)return privateJson({error:error.issues[0]?.message??'The submitted details are invalid.'},400);
    return privateJson({error:'Your account request could not be completed. Please retry.'},503);
  }
}
export async function accountBody<T>(request:Request,schema:z.ZodType<T>):Promise<T>{
  if(request.headers.get('content-type')?.split(';')[0]?.trim()!=='application/json')throw new InvalidAccountInput(415,'JSON is required.');
  const body=await readJsonBody(request,65536);
  if(!body.ok)throw new InvalidAccountInput(body.error==='BODY_TOO_LARGE'?413:400,'The submitted details are invalid.');
  return schema.parse(body.value);
}
