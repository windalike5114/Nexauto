import 'server-only';
import {z} from 'zod';
import {makeCheckoutProgress, makeReadUnfinishedCheckouts} from '../../../application/checkout-progress';
import {makeCheckoutProgressRepository} from '../../checkout-progress';
import {makeCheckoutProgressHandlers} from '../../../interface/checkout-progress';
import {hasProjectSessionCookie} from '../../../interface/auth';
import {quotaHash, quotaSecret, quotaSession, trustedQuotaNetwork, makeDatabaseQuotaStore} from '../../quota';
import {serviceDatabase} from '../database';
import {createSessionClient} from '../session-server';
import {checkAdminAccess} from '../admin-access';

const repository = makeCheckoutProgressRepository(serviceDatabase);
const actions = makeCheckoutProgress(repository, Date.now);
const quota = makeDatabaseQuotaStore();

async function identity(request: Request, write: boolean) {
  const client = await createSessionClient();
  const {data: {user}, error} = await client.auth.getUser();
  if (error && hasProjectSessionCookie(request.headers.get('cookie'), process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''))
    throw new Error('Authentication unavailable');
  const secret = quotaSecret(), session = await quotaSession(request, secret);
  if (session.setCookie) return {subject: null, cookie: session.setCookie, allowed: false};
  const subject = await quotaHash(secret, 'checkout-subject', user ? `user:${user.id}` : `guest:${session.id}`);
  if (!write) return {subject, cookie: null, allowed: true};
  const network = await trustedQuotaNetwork(request);
  const decision = await quota.consume({requestClass: 'api', vehicleHash: null,
    networkHash: await quotaHash(secret, 'checkout-progress-network', network),
    sessionHash: await quotaHash(secret, 'checkout-progress-subject', subject)});
  return {subject, cookie: null, allowed: decision.allowed};
}

export const checkoutProgressHandlers = makeCheckoutProgressHandlers({...actions, identity});
export const loadUnfinishedCheckouts = makeReadUnfinishedCheckouts(repository, checkAdminAccess);

export async function linkCheckoutProgress(subject: string, revision: string | null, orderId: string) {
  const parsed = z.string().regex(/^[1-9]\d{0,8}$/).transform(Number).safeParse(revision);
  if (!parsed.success) return;
  const result = await actions.submitted(subject, parsed.data, orderId);
  if (!result.ok) console.error('checkout.progress-link-unavailable');
}
