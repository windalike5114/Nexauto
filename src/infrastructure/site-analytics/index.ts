import type {SupabaseClient} from '@supabase/supabase-js';
import {z} from 'zod';
import {channels, feedbackReasons, type SiteAnalyticsRepository} from '../../domain/site-analytics';

const count = z.number().int().nonnegative();
const channel = z.enum(channels);
const device = z.enum(['mobile', 'desktop']);
const date = z.iso.datetime({offset: true});
const counts = z.object({
  visits: count, products: count, carts: count, checkout: count, handedOff: count, paid: count,
});
const overview = z.object({
  funnel: counts,
  sources: z.array(counts.extend({channel, device, campaign: z.string().nullable()})),
  pages: z.array(z.object({path: z.string(), views: count, activeSeconds: count})),
  events: z.array(z.object({name: z.string(), count})),
  feedback: z.array(z.object({reason: z.enum(feedbackReasons), count})),
  visits: z.array(z.object({visitId: z.uuid(), startedAt: date, path: z.string(), channel, device})),
  checkouts: z.object({orders: count, paid: count, open: count, expired: count, errors: count, failures: count}),
  recent: z.array(z.object({
    orderId: z.uuid().nullable(), visitId: z.uuid().nullable(), orderNumber: z.string().nullable(),
    total: z.number().nullable(), createdAt: date, status: z.string(), reason: z.string().nullable(),
  })),
});
const visit = z.object({
  startedAt: date, channel, device, campaign: z.string().nullable(),
  path: z.array(z.object({pageId: z.uuid(), path: z.string(), viewedAt: date, activeSeconds: count})),
  timeline: z.array(z.object({
    name: z.string(), at: date, path: z.string().nullable(), reason: z.string().nullable(), orderId: z.uuid().nullable(),
  })),
}).nullable();

export function makeSiteAnalyticsRepository(database: () => SupabaseClient): SiteAnalyticsRepository {
  return {
    async recordBrowser(event) {
      const {error} = await database().from('site_browser_events').upsert({
        id: event.id, visit_id: event.visitId, page_id: event.pageId, name: event.name, path: event.path,
        channel: event.channel, device: event.device, campaign: event.campaign ?? null,
        seconds: event.seconds ?? null, reason: event.reason ?? null,
      },{onConflict:'id',ignoreDuplicates:true}).abortSignal(AbortSignal.timeout(1800));
      if (error && error.code !== '23505') throw error;
    },
    async recordCheckout(event) {
      const {error} = await database().from('site_checkout_events').upsert({
        id: event.id, visit_id: event.visitId, order_id: event.orderId, name: event.name, reason: event.reason,
        ...(event.occurredAt ? {occurred_at: event.occurredAt} : {}),
      },{onConflict:'id',ignoreDuplicates:true}).abortSignal(AbortSignal.timeout(1800));
      if (error && error.code !== '23505') throw error;
    },
    async overview(days) {
      const {data, error} = await database().rpc('site_analytics_overview', {p_days: days});
      if (error) throw error;
      return overview.parse(data);
    },
    async visit(id) {
      const {data, error} = await database().rpc('site_analytics_visit', {p_visit: id});
      if (error) throw error;
      return visit.parse(data);
    },
  };
}
