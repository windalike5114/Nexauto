import type {z} from 'zod';
import {readJsonBody,privateJson} from '../http';
import type {Result} from '../../domain/result';
export async function recoveryBody<T>(request:Request,schema:z.ZodType<T>):Promise<Result<T,Response>>{
  if(request.headers.get('content-type')?.split(';')[0]?.trim()!=='application/json')return {ok:false,error:privateJson({error:'JSON is required.'},415)};
  const body=await readJsonBody(request,65536);
  if(!body.ok)return {ok:false,error:privateJson({error:'Invalid request body.'},body.error==='BODY_TOO_LARGE'?413:400)};
  const parsed=schema.safeParse(body.value);
  return parsed.success?{ok:true,value:parsed.data}:{ok:false,error:privateJson({error:'Invalid recovery request.'},400)};
}
