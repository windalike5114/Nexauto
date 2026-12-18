import {z} from 'zod';
import {LegacyCartItemSchema,CouponBenefitSchema} from '../commerce-validation';
import type {CartItem} from '../../domain/storefront';
import {normalizeCartLine} from '../../domain/cart';
import {responseError,withRequestDeadline} from '../http';
import {readResumeCookie,writeResumeCookie} from './resume-cookie';
export {cartDrawerAmounts} from './presentation';
const storedCart=z.array(LegacyCartItemSchema).max(100);
const savedCoupon=z.object({couponCode:z.string().max(64)});
const couponReply=z.object({code:z.string().min(1).max(64),discount:z.number().finite().nonnegative(),label:z.string(),benefit:CouponBenefitSchema.optional()});
export type CouponReply=z.infer<typeof couponReply>;
export function decodeStoredCart(value:string|null):CartItem[]{
  try{const parsed=storedCart.safeParse(JSON.parse(value??'[]'));return parsed.success?parsed.data.map(normalizeCartLine):[];}
  catch{return [];}
}
export function decodeSavedCoupon(value:string|null){
  try{const parsed=savedCoupon.safeParse(JSON.parse(value??'null'));return parsed.success?parsed.data.couponCode:'';}
  catch{return '';}
}
export async function validateCartCoupon(code:string,amount:number,signal?:AbortSignal,transport:typeof fetch=fetch):Promise<CouponReply>{
  return withRequestDeadline(async requestSignal=>{
  const response=await transport('/api/coupons/validate',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({code,amount}),signal:requestSignal});
  const body:unknown=await response.json();
  if(!response.ok)throw new Error(responseError(body,'Coupon code is not valid.'));
  const parsed=couponReply.parse(body);
  if(parsed.discount>amount)throw new Error('Coupon discount exceeds the cart amount.');
  return parsed;
  },10000,signal);
}
export function readCartStorage(key:string,session=false){
  try{return (session?window.sessionStorage:window.localStorage).getItem(key);}catch{return null;}
}
export function writeCartStorage(key:string,value:string|null,session=false){
  try{const storage=session?window.sessionStorage:window.localStorage;
    if(value===null)storage.removeItem(key);else storage.setItem(key,value);
  }catch{/* In-memory shopping continues when storage is unavailable. */}
}
const requestKey='nexauto-checkout-request-id';
const resumeKey='nexauto-checkout-resume-id';
const validRequestKey=z.string().regex(/^[a-zA-Z0-9_-]{1,120}$/);
export function readCheckoutResumeRequest(){
  const parsed=validRequestKey.safeParse(readCartStorage(resumeKey,true) ?? readCartStorage(requestKey,true) ?? readResumeCookie()?.key);
  return parsed.success?parsed.data:null;
}
export function rememberCheckoutResumeRequest(key:string,hash?:string){
  const parsed=validRequestKey.safeParse(key);
  if(parsed.success){writeCartStorage(resumeKey,parsed.data,true);writeResumeCookie({key:parsed.data,hash});}
}
export function clearCheckoutResumeRequest(){writeCartStorage(resumeKey,null,true);writeResumeCookie(null);}
export function invalidateCheckoutRequest(){
  writeCartStorage(requestKey,null,true);writeCartStorage(`${requestKey}:content`,null,true);
  const reference=readResumeCookie();if(reference)writeResumeCookie({key:reference.key});
}
export function stableCheckoutRequest(contentHash?:string,legacyHash?:string){
  const reference=readResumeCookie();
  if(contentHash&&reference?.hash===contentHash&&!readCartStorage(requestKey,true)){
    writeCartStorage(requestKey,reference.key,true);writeCartStorage(`${requestKey}:content`,contentHash,true);
    return reference.key;
  }
  if(contentHash&&legacyHash&&readCartStorage(`${requestKey}:content`,true)===legacyHash)
    writeCartStorage(`${requestKey}:content`,contentHash,true);
  if(contentHash&&readCartStorage(`${requestKey}:content`,true)!==contentHash){
    invalidateCheckoutRequest();writeCartStorage(`${requestKey}:content`,contentHash,true);
  }
  const saved=readCartStorage(requestKey,true);if(saved)return saved;
  const id=crypto.randomUUID();writeCartStorage(requestKey,id,true);return id;
}
