import {createSessionClient} from '../session-server';
import {hasProjectSessionCookie} from '../../../interface/auth';
import {makeCheckoutResumeGet,decodeCheckoutResumePayment} from '../../../interface/checkout';
import {makeReadCheckoutResume} from '../../../application/checkout';
import {makeCheckoutResumeRepository} from '../../checkout';
import {serviceDatabase} from '../database';
import {quotaHash,quotaSecret,quotaSession} from '../../quota';

const read = makeReadCheckoutResume(makeCheckoutResumeRepository(serviceDatabase,decodeCheckoutResumePayment),Date.now);
export const checkoutResumeGET = makeCheckoutResumeGet(async (requestKey,request) => {
  const client = await createSessionClient();
  const {data:{user},error} = await client.auth.getUser();
  if (error && hasProjectSessionCookie(request.headers.get('cookie'),process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''))
    return {ok:false,error:'CHECKOUT_RESUME_UNAVAILABLE'};
  const secret = quotaSecret(),session = await quotaSession(request,secret);
  if (!user && session.setCookie) return {ok:true,value:null};
  const subject = await quotaHash(secret,'checkout-subject',user ? `user:${user.id}` : `guest:${session.id}`);
  return read(subject,requestKey);
});
