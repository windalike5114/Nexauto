import {z} from 'zod';
import type {DraftReturn} from '../../domain/checkout-draft-followup';
import type {Result} from '../../domain/result';
import {isSameOrigin,privateJson,readJsonBody} from '../http';
export {draftReminderMessage} from './message';
export {requestDraftResume} from './client';
export function draftReturnSummary(value:DraftReturn){return {email:value.progress.email,revision:value.progress.revision,items:value.items};}
export type DraftReturnSummary=ReturnType<typeof draftReturnSummary>;
export const draftResumeCookie='nexauto_draft_resume';
const token=z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export function readDraftResumeToken(cookie:string|null){
  const raw=cookie?.split(';').map(value=>value.trim()).find(value=>value.startsWith(draftResumeCookie+'='))?.slice(draftResumeCookie.length+1);
  const value=token.safeParse(raw);return value.success?value.data:null;
}
export function makeDraftReturnEntry(secure:boolean){return async(request:Request)=>{
  const params=new URL(request.url).searchParams,parsed=z.object({token}).strict().safeParse(Object.fromEntries(params));
  if(!parsed.success||params.size!==1)return privateJson({error:'This saved checkout link is invalid.'},400);
  return new Response(null,{status:303,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow',
    Location:new URL('/checkout/draft-resume',request.url).href,
    'Set-Cookie':`${draftResumeCookie}=${parsed.data.token}; Path=/; Max-Age=604800; HttpOnly; SameSite=Lax${secure?'; Secure':''}`}});
};}
type Identity={subject:string|null;email:string|null;cookie:string|null};
type Dependencies={identity(request:Request):Promise<Identity>;read(value:string):Promise<Result<DraftReturn|null,{code:string}>>;
  resume(value:string,subject:string,revision:number):Promise<boolean>};
export function makeDraftResumePost(deps:Dependencies){return async(request:Request)=>{
  if(!isSameOrigin(request))return privateJson({error:'Cross-site checkout is not allowed.'},403);
  if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return privateJson({error:'JSON is required.'},415);
  const body=await readJsonBody(request,1024);
  const parsed=body.ok?z.object({revision:z.number().int().positive(),replace:z.literal(true)}).strict().safeParse(body.value):null;
  const savedToken=readDraftResumeToken(request.headers.get('cookie'));
  if(!parsed?.success||!savedToken)return privateJson({error:'This saved checkout link is invalid.'},400);
  try{
    const identity=await deps.identity(request);
    if(!identity.subject){const response=privateJson({error:'Allow essential cookies and try again.'},428);if(identity.cookie)response.headers.set('Set-Cookie',identity.cookie);return response;}
    const saved=await deps.read(savedToken);
    if(!saved.ok)return privateJson({error:'Saved checkout is temporarily unavailable.'},503);
    if(!saved.value)return privateJson({error:'This saved checkout is no longer available.'},410);
    if(identity.email&&identity.email.toLowerCase()!==saved.value.progress.email.toLowerCase())
      return privateJson({error:'Open this link in a browser signed out of the other customer account.'},403);
    if(saved.value.progress.revision!==parsed.data.revision||!await deps.resume(savedToken,identity.subject,parsed.data.revision))
      return privateJson({error:'Saved checkout changed. Reload this page before continuing.'},409);
    return privateJson({items:saved.value.items});
  }catch{return privateJson({error:'Saved checkout is temporarily unavailable.'},503);}
};}
