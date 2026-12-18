import {z} from 'zod';
import type {CartItem} from '../../domain/storefront';
import type {Result} from '../../domain/result';
import {LegacyCartItemSchema} from '../commerce-validation';
import {responseError,withRequestDeadline} from '../http';
export async function requestDraftResume(revision:number,transport:typeof fetch=fetch):Promise<Result<CartItem[],{message:string}>>{
  try{return await withRequestDeadline(async signal=>{
    const send=()=>transport('/api/checkout/progress/resume',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',
      body:JSON.stringify({revision,replace:true}),signal});
    let response=await send();
    if(response.status===428)response=await send();
    const body:unknown=await response.json(),parsed=z.object({items:z.array(LegacyCartItemSchema).min(1).max(100)}).safeParse(body);
    if(response.ok&&parsed.success)return {ok:true,value:parsed.data.items};
    return {ok:false,error:{message:responseError(body,'Your saved checkout could not be opened. Reload this page and try again.')}};
  },12000);}catch{return {ok:false,error:{message:'Saved checkout could not connect. Please try again.'}};}
}
