import 'server-only';
import {after} from 'next/server';
import {makeSiteAnalytics} from '../../../application/site-analytics';
import type {CheckoutEvent} from '../../../domain/site-analytics';
import {analyticsVisit, makeSiteAnalyticsPost} from '../../../interface/site-analytics';
import {makeDatabaseQuotaStore, quotaHash, trustedQuotaNetwork, quotaSecret} from '../../quota';
import {makeSiteAnalyticsRepository} from '../../site-analytics';
import {checkAdminAccess} from '../admin-access';
import {serviceDatabase} from '../database';

const actions = makeSiteAnalytics(makeSiteAnalyticsRepository(serviceDatabase), checkAdminAccess);
const quota = makeDatabaseQuotaStore();
export const siteAnalyticsPOST = makeSiteAnalyticsPost(actions, async (request, visitId) => {
  const secret = quotaSecret();
  const [networkHash, sessionHash] = await Promise.all([
    trustedQuotaNetwork(request).then(network=>quotaHash(secret, 'analytics-network', network)),
    quotaHash(secret, 'analytics-visit', visitId),
  ]);
  return (await quota.consume({networkHash, sessionHash, vehicleHash: null, requestClass: 'api'})).allowed;
});
export const loadSiteAnalytics = actions.overview;
export const loadAnalyticsVisit = actions.visit;

export function queueCheckoutAnalytics(request: Request, event: Omit<CheckoutEvent, 'id' | 'visitId'>, id?: string) {
  const visitId = analyticsVisit(request);
  recordProviderAnalytics({...event, id: id ? `${id}:${visitId ?? 'unlinked'}` : crypto.randomUUID(), visitId});
}

export function recordProviderAnalytics(event: CheckoutEvent) {
  const captured = {...event, occurredAt: event.occurredAt ?? new Date().toISOString()};
  try {
    after(async () => {
      const result = await actions.checkout(captured);
      if (!result.ok) console.error('site-analytics.checkout-write-failed', {event: event.name});
    });
  } catch {
    console.error('site-analytics.schedule-failed', {event: event.name});
  }
}
