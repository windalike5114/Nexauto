import {z} from 'zod';
import type {Result} from '../../domain/result';
import {responseError} from '../http';
export type ContactSubmission={name:string;email:string;message:string;partOrSku?:string;vehicle?:string;company?:string;
  sourcePage?:string;sourceUrl?:string;productName?:string;productSku?:string};
const reply=z.object({ok:z.literal(true)});
export async function requestContact(input:ContactSubmission,transport:typeof fetch=fetch):Promise<Result<void,{message:string}>>{
  try{
    const response=await transport('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
    const body:unknown=await response.json();
    if(response.ok&&reply.safeParse(body).success)return {ok:true,value:undefined};
    return {ok:false,error:{message:responseError(body,'We could not send your enquiry. Please try again.')}};
  }catch{return {ok:false,error:{message:'We could not send your enquiry. Please try again.'}};}
}
export function requestNewsletterSignup(email:string,sourceUrl:string){
  return requestContact({name:'Newsletter subscriber',email,partOrSku:'Newsletter',
    message:'Please subscribe this customer to NexAutoParts newsletter updates.',sourcePage:'Homepage newsletter',sourceUrl});
}
