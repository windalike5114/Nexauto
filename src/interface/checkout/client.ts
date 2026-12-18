import {z} from 'zod';
import type {CartItem} from '../../domain/storefront';
import type {CheckoutShippingAddress} from '@/lib/domain/checkout';
import type {Result} from '../../domain/result';
import {CheckoutShippingAddressSchema} from '../commerce-validation';
import {responseError,withRequestDeadline} from '../http';
import {rememberCheckoutResumeRequest} from '../cart';
import {canonicalCheckout} from '../../domain/checkout';
import {checkoutAnalyticsHeaders, trackSiteEvent} from '../site-analytics';
export type CheckoutPayload={items:CartItem[];customer:{email:string};shippingAddress:CheckoutShippingAddress;
  billingAddress?:CheckoutShippingAddress;hasDifferentShippingAddress?:boolean;
  couponCode?:string;welcomeRewardApplied:boolean};
const details=z.object({email:z.email(),address:CheckoutShippingAddressSchema,billingAddress:CheckoutShippingAddressSchema.optional()});
const checkoutUrl=z.object({url:z.url().refine(value=>{
  const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password;
})});
export const emptyCheckoutAddress:CheckoutShippingAddress={recipientName:'',phone:'',line1:'',line2:'',suburb:'',city:'',region:'',postcode:'',country:'NZ',source:'manual',formatted:''};
export function validateCheckoutDetails(email:string,address:CheckoutShippingAddress,billingAddress?:CheckoutShippingAddress){
  return details.safeParse({email:email.trim(),address,billingAddress});
}
async function checkoutHashes(payload:CheckoutPayload,body:string){
  const digest=async(value:string)=>{
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
    return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
  };
  return Promise.all([digest(canonicalCheckout(payload)),digest(body)]);
}
export async function requestCheckout(payload:CheckoutPayload,requestId:(hash:string,legacyHash?:string)=>string,transport:typeof fetch=fetch,progressRevision?:number):Promise<Result<string,{message:string}>>{
  let submitted=false;
  try{
    return await withRequestDeadline(async signal=>{
    const identity=await transport('/api/checkout',{method:'GET',cache:'no-store',signal});
    signal.throwIfAborted();
    if(!identity.ok){
      trackSiteEvent('checkout_connection_error');
      return {ok:false,error:{message:'Checkout session unavailable. Please retry.'}};
    }
    const body=JSON.stringify(payload);
    const [hash,legacyHash]=await checkoutHashes(payload,body);
    signal.throwIfAborted();
    const key=requestId(hash,legacyHash);
    rememberCheckoutResumeRequest(key,hash);
    submitted=true;
    const response=await transport('/api/checkout',{method:'POST',headers:{'Content-Type':'application/json','x-checkout-request-id':key,
      ...(progressRevision?{'x-checkout-progress-revision':String(progressRevision)}:{}),...checkoutAnalyticsHeaders()},body,signal});
    const value:unknown=await response.json(),parsed=checkoutUrl.safeParse(value);
    signal.throwIfAborted();
    if(response.ok&&parsed.success)return {ok:true,value:parsed.data.url};
    if(response.status===428)return {ok:false,error:{message:'Checkout needs essential cookies. Allow cookies for this site, or open it in your browser, then try again.'}};
    return {ok:false,error:{message:responseError(value,'Checkout could not be started. Please try again.')}};
    },25000);
  }catch{trackSiteEvent('checkout_connection_error');return {ok:false,error:{message:submitted
    ?'We could not confirm the payment page opened. Your cart and details are kept. Try again to resume this checkout. If you have already paid, contact us before paying again.'
    :'Checkout could not connect. Check your connection and try again.'}};}
}
