import {z} from 'zod';
import type {EmailEventPatch,MailError} from '../../domain/mail';
import type {Result} from '../../domain/result';
import {privateJson,readTextBody} from '../http';
const signedEvent=z.object({type:z.string(),data:z.object({email_id:z.string().optional(),id:z.string().optional(),
  error:z.object({message:z.string().optional(),name:z.string().optional()}).optional()})});
const statuses:Record<string,string>={'email.delivered':'delivered','email.delivery_delayed':'delayed',
  'email.bounced':'bounced','email.failed':'failed','email.complained':'complained'};
type Dependencies={configured:()=>boolean;verify(body:string,headers:Record<string,string>):unknown;
  record(id:string,patch:EmailEventPatch):Promise<Result<void,MailError>>};
export function makeMailWebhook(deps:Dependencies){return (request:Request)=>handle(deps,request);}

async function handle(deps:Dependencies,request:Request){
  if(!deps.configured())return privateJson({error:'Mail webhook unavailable.'},503);
  const body=await readTextBody(request,1024*1024);
  if(!body.ok)return privateJson({error:'Invalid webhook body.'},body.error==='BODY_TOO_LARGE'?413:400);
  try{
    const headers=Object.fromEntries(['svix-id','svix-timestamp','svix-signature'].map(key=>[key,request.headers.get(key)??'']));
    const payload=signedEvent.parse(deps.verify(body.value,headers));
    const status=statuses[payload.type],id=payload.data.email_id??payload.data.id;
    if(status&&id){
      const result=await deps.record(id,{status,errorCode:payload.data.error?.message??payload.data.error?.name??null});
      if(!result.ok)return privateJson({error:'Mail event storage unavailable.'},503);
    }
    return privateJson({received:true});
  }catch{return privateJson({error:'Invalid mail webhook.'},400);}
}
