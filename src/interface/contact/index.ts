import {z} from 'zod';
import type {makeSubmitContact} from '../../application/contact';
import {isSameOrigin,privateJson,readJsonBody} from '../http';
export {requestContact,requestNewsletterSignup} from './client';
const text=(max:number)=>z.string().transform(value=>value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,'').trim().slice(0,max));
const optionalText=(max:number)=>text(max).default('');
const command=z.object({name:text(120).pipe(z.string().min(1)),email:text(254).transform(value=>value.toLowerCase()).pipe(z.email()),
  message:text(2000).pipe(z.string().min(1)),partOrSku:optionalText(160),sourcePage:optionalText(160).transform(value=>value||'Website'),
  sourceUrl:optionalText(500).transform(sourceUrl),productName:optionalText(160),productSku:optionalText(120),vehicle:optionalText(500),
  company:optionalText(160)});
function sourceUrl(value:string){
  try{const parsed=new URL(value);if(['http:','https:'].includes(parsed.protocol))return parsed.toString();}catch{/* Use a public website source below. */}
  return 'https://nexautoparts.co.nz';
}
type Dependencies={submit:ReturnType<typeof makeSubmitContact>;rateLimited:(key:string)=>boolean};
export function makeContactHandler(deps:Dependencies){
  return async(request:Request)=>{
    if(!isSameOrigin(request))return privateJson({error:'Cross-site request rejected.'},403);
    const ip=request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()||request.headers.get('x-real-ip')||'unknown';
    if(deps.rateLimited(ip))return privateJson({error:'Too many requests. Please try again later.'},429);
    const body=await readJsonBody(request,16384);
    if(!body.ok)return privateJson({error:'Invalid request.'},body.error==='BODY_TOO_LARGE'?413:400);
    const bait=z.object({company:z.string().max(1000)}).safeParse(body.value);
    if(bait.success&&bait.data.company)return privateJson({ok:true});
    const parsed=command.safeParse(body.value);
    if(!parsed.success)return privateJson({error:'Name, email, and message are required.'},400);
    const {company:_company,...input}=parsed.data;
    const result=await deps.submit(input);
    return result.ok?privateJson({ok:true}):privateJson({error:"We couldn't send your enquiry. Please try again or email support@nexautoparts.co.nz."},503);
  };
}
