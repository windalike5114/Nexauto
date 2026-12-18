import 'server-only';
import {after} from 'next/server';
import {createHash} from 'node:crypto';
import {makeMetaCapi, makeOptionalConversion} from '../../../application/meta-capi';
import type {StripeWebhookEventCommand} from '@/lib/domain/webhooks';
import {capiPaidSession, makeCapiBrowserPost, makeCapiFlushGet} from '../../../interface/meta-capi';
import {makeCapiGateway, makeCapiRepository, requestCapiContext, requestCapiEligibility, capiContact} from '../../meta-capi';
import {makeDatabaseQuotaStore, quotaHash, trustedQuotaNetwork, quotaSecret} from '../../quota';
import {opsAuthorization} from '../../ops';
import {requestAdvertisingDefault} from '../../marketing';
import {serviceDatabase} from '../database';

export function capiEnabled() {
  return process.env.VERCEL_ENV === 'production' && process.env.META_CAPI_ENABLED !== 'false' &&
    Boolean(process.env.META_CAPI_ACCESS_TOKEN);
}
function actions() {
  return makeMetaCapi({
    repository: makeCapiRepository(serviceDatabase), now: Date.now,
    gateway: makeCapiGateway({pixelId: process.env.META_PIXEL_ID ?? '1615532242770350',
      token: process.env.META_CAPI_ACCESS_TOKEN ?? '', version: 'v25.0',
      ...(process.env.META_CAPI_TEST_EVENT_CODE ? {testCode: process.env.META_CAPI_TEST_EVENT_CODE} : {})}),
  });
}

export async function saveCapiCheckout(request: Request, orderId: string, contact: {
  email: string | null; phone: string | null; skus: string[];
}) {
  if (process.env.VERCEL_ENV !== 'production') return;
  const result = await makeOptionalConversion(async () => {
    const enabled = capiEnabled();
    const context = enabled ? await matchingContext(request) : null;
    const enriched = context ? {...capiContact(context, contact.email, contact.phone), contentIds: contact.skus} : null;
    return (await actions().saveContext(orderId, enriched,
      requestCapiEligibility(request, enabled, context, context?.basis === 'nz_default'))).ok;
  })(undefined);
  if (!result.ok) console.error('meta-capi.context-unavailable');
}

async function matchingContext(request: Request) {
  const defaultAllowed = await requestAdvertisingDefault(request);
  if (!requestCapiContext(request, '', defaultAllowed)) return null;
  let address = '';
  try {address = await trustedQuotaNetwork(request);} catch { /* Optional matching cannot block checkout. */ }
  return requestCapiContext(request, address, defaultAllowed);
}

export function queueCapiPurchase(command: StripeWebhookEventCommand) {
  if (!capiEnabled() || !capiPaidSession(command)) return;
  try {
    after(async () => {
      const result = await makeOptionalConversion(enqueueCapiPurchase)(command);
      if (!result.ok) console.error('meta-capi.purchase-unavailable');
      await flushCapiEvents();
    });
  } catch {console.error('meta-capi.schedule-unavailable');}
}

export async function enqueueCapiPurchase(command: StripeWebhookEventCommand) {
  if (!capiEnabled()) return true;
  const payment = capiPaidSession(command);
  if (!payment) return true;
  const app = actions();
  const context = await app.context(payment.orderId);
  if (!context.ok) return false;
  if (!context.value) return true;
  const result = await app.enqueue({
    event_name: 'Purchase',
    event_id: `purchase_${createHash('sha256').update(payment.sessionId).digest('hex')}`,
    event_time: payment.time, action_source: 'website',
    event_source_url: 'https://nexautoparts.co.nz/checkout',
    user_data: context.value.user, custom_data: {value: payment.amount, currency: 'NZD',
      ...(context.value.contentIds ? {content_ids: context.value.contentIds} : {})},
  }, payment.orderId);
  return result.ok;
}

export async function flushCapiEvents() {
  if (!capiEnabled()) return;
  const result = await actions().flush();
  if (!result.ok) console.error('meta-capi.delivery-unavailable');
  return result;
}

function scheduleCapiFlush() {
  after(async () => {await flushCapiEvents();});
}

const quota = makeDatabaseQuotaStore();
export const capiBrowserPOST = makeCapiBrowserPost({
  enabled: capiEnabled, context: matchingContext, now: Date.now,
  async allow(request) {
    const secret = quotaSecret();
    const networkHash = await quotaHash(secret, 'capi-network', await trustedQuotaNetwork(request));
    return (await quota.consume({networkHash, sessionHash: networkHash, vehicleHash: null, requestClass: 'api'})).allowed;
  },
  async record(event) {
    const result = await actions().enqueue(event);
    if (result.ok) scheduleCapiFlush();
    return result;
  },
});

export const capiFlushGET = makeCapiFlushGet({
  authorize: header => opsAuthorization(header, [process.env.CRON_SECRET]),
  enabled: capiEnabled,
  flush: flushCapiEvents,
});
