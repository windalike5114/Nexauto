import {z} from 'zod';
import {CheckoutShippingAddressSchema} from '../commerce-validation';
import {isSameOrigin,privateJson,withRequestDeadline} from '../http';
import type {Result} from '../../domain/result';
import type {CheckoutResumeDetails,CheckoutResumeError} from '../../domain/checkout';

export const checkoutResumeSchema = z.object({
  email:z.email(), billingAddress:CheckoutShippingAddressSchema, shippingAddress:CheckoutShippingAddressSchema,
  hasDifferentShippingAddress:z.boolean(), deliveryNotes:z.string().max(500), canReuse:z.boolean(),
});
const requestKey = z.string().regex(/^[a-zA-Z0-9_-]{1,120}$/);
export function makeCheckoutResumeGet(read: (key:string,request:Request) => Promise<Result<(CheckoutResumeDetails & {canReuse:boolean}) | null,CheckoutResumeError>>) {
  return async (request:Request) => {
    if (!isSameOrigin(request) || request.headers.get('sec-fetch-site') === 'cross-site')
      return privateJson({error:'Cross-site checkout is not allowed.'},403);
    const params = new URL(request.url).searchParams;
    const key = requestKey.safeParse(params.get('request_id'));
    if (!key.success || params.size !== 1) return privateJson({error:'Invalid checkout reference.'},400);
    try {
      const result = await read(key.data,request);
      if (!result.ok) return result.error==='CHECKOUT_RECOVERY_REQUIRED'
        ? privateJson({error:'This checkout needs confirmation. Please contact us before paying again.'},409)
        : privateJson({error:'Saved checkout details could not be restored.'},503);
      return privateJson({draft:result.value ? checkoutResumeSchema.parse(result.value) : null});
    } catch { return privateJson({error:'Saved checkout details could not be restored.'},503); }
  };
}
export async function requestCheckoutResume(key:string|null,transport:typeof fetch=fetch) {
  if (!key) return {ok:true,value:null} satisfies Result<null,never>;
  try {
    return await withRequestDeadline(async signal=>{
    const response = await transport(`/api/checkout/resume?request_id=${encodeURIComponent(key)}`,{cache:'no-store',credentials:'same-origin',signal});
    if(response.status===409)return {ok:false,error:{message:'This checkout needs confirmation. Please contact us before paying again.',blocked:true}} satisfies Result<never,{message:string;blocked:boolean}>;
    const parsed = z.object({draft:checkoutResumeSchema.nullable()}).safeParse(await response.json());
    if (response.ok && parsed.success) return {ok:true,value:parsed.data.draft} satisfies Result<unknown,never>;
    return {ok:false,error:{message:'Saved details could not be restored. Please enter your details again.',blocked:false}} satisfies Result<never,{message:string;blocked:boolean}>;
    },8000);
  } catch { /* Keep the form usable without exposing unvalidated draft data. */ }
  return {ok:false,error:{message:'Saved details could not be restored. Please enter your details again.',blocked:false}} satisfies Result<never,{message:string;blocked:boolean}>;
}
