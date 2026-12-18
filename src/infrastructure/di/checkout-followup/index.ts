import 'server-only';
import Stripe from 'stripe';
import { makeCheckoutFollowup, makeCheckoutFollowupInspection } from '@/src/application/checkout-followup';
import type { FollowupCandidate } from '@/src/domain/checkout-followup';
import { followupMessage, makeUnsubscribeHandler } from '@/src/interface/checkout-followup';
import { isLiveUnpaidCheckout, makeFollowupRepository, readFollowupCheckout, unsubscribeFollowup } from '../../checkout-followup';
import { opsAuthorization } from '../../ops';
import { serviceDatabase } from '../database';
import { sendEmail } from '../mail';
import { emailPresentation } from '../mail-config';
import { createFollowupReturnLink } from '../saved-checkout';
import {draftFollowupRun,draftFollowupRepository} from '../checkout-draft-followup';

async function paymentFollowup(request: Request) {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (process.env.VERCEL_ENV !== 'production' || process.env.CHECKOUT_FOLLOWUP_ENABLED !== 'true') {
    return Response.json({ enabled: false });
  }
  const sendEnabled = process.env.CHECKOUT_FOLLOWUP_SEND_ENABLED === 'true'
    && new URL(request.url).searchParams.get('inspect') !== '1';
  if (!secret || !/^(sk|rk)_live_/.test(secret) || (sendEnabled && !process.env.RESEND_API_KEY)) {
    return Response.json({ error: 'Checkout follow-up unavailable' }, { status: 503 });
  }
  const stripe = new Stripe(secret, { timeout: 7000, maxNetworkRetries: 0 });
  const dependencies = {
    repository: makeFollowupRepository(serviceDatabase),
    readCheckout: (candidate: FollowupCandidate) => readFollowupCheckout(stripe, candidate),
    isUnpaid: (candidate: FollowupCandidate) => isLiveUnpaidCheckout(stripe, candidate),
  };
  if (!sendEnabled) {
    const inspected = await makeCheckoutFollowupInspection(dependencies)();
    if (!inspected.ok) return Response.json({ error: inspected.error.code }, { status: 503 });
    return Response.json({ ...inspected.value, sendEnabled }, { status: inspected.value.failed ? 503 : 200 });
  }
  const run = makeCheckoutFollowup({
    ...dependencies,
    createReturnLink: createFollowupReturnLink,
    async send(delivery) { await sendEmail(followupMessage(delivery, emailPresentation())); },
  });
  const result = await run();
  if (!result.ok) return Response.json({ error: result.error.code }, { status: 503 });
  return Response.json(result.value, { status: result.value.failed ? 503 : 200 });
}

export async function checkoutFollowupGET(request:Request){
  const authorization=opsAuthorization(request.headers.get('authorization'),[process.env.CRON_SECRET]);
  if(authorization!==200)return Response.json({error:authorization===401?'Unauthorized':'Checkout follow-up unavailable'},{status:authorization});
  const [payment,drafts]=await Promise.all([paymentFollowup(request),draftFollowupRun(request)]);
  const body:unknown=await payment.json();
  return Response.json({...typeof body==='object'&&body!==null&&!Array.isArray(body)?body:{},drafts},{status:payment.status>=500||drafts.failed?503:payment.status});
}
export const checkoutFollowupUnsubscribe = makeUnsubscribeHandler(async token => {
  await Promise.all([unsubscribeFollowup(serviceDatabase(),token),draftFollowupRepository.unsubscribe(token)]);
});
