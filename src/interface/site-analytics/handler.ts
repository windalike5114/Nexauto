import {z} from 'zod';
import {analyticsPath, browserEventNames, channels, safeCampaign} from '../../domain/site-analytics';
import type {makeSiteAnalytics} from '../../application/site-analytics';
import {isSameOrigin, privateJson, readJsonBody} from '../http';

export const analyticsConsentKey = 'nexauto-site-analytics';
export const analyticsVisitHeader = 'x-nexauto-analytics-visit';
const browserEvent = z.object({
  id: z.uuid(), visitId: z.uuid(), pageId: z.uuid(), name: z.enum(browserEventNames),
  path: z.string().max(160).refine(path => analyticsPath(path) === path),
  channel: z.enum(channels), device: z.enum(['mobile', 'desktop']),
  campaign: z.string().max(48).refine(value => safeCampaign(value) !== null).optional(),
  seconds: z.number().int().min(1).max(30).optional(),
}).strict().refine(event => (event.name === 'page_active') === (event.seconds !== undefined))
  .refine(event => event.name === 'checkout_returned' ? event.path === '/checkout/cancel' : event.name !== 'exit_feedback');

function analyticsPermitted(request: Request) {
  return request.headers.get('dnt') !== '1' && request.headers.get('sec-gpc') !== '1' &&
    !request.headers.get('cookie')?.split(';').some(value => value.trim() === `${analyticsConsentKey}=denied`);
}

export function analyticsVisit(request: Request) {
  const id = z.uuid().safeParse(request.headers.get(analyticsVisitHeader));
  return analyticsPermitted(request) && id.success ? id.data : null;
}

export function makeSiteAnalyticsPost(actions: Pick<ReturnType<typeof makeSiteAnalytics>, 'browser'>,
  allow: (request: Request, visitId: string) => Promise<boolean>) {
  return async (request: Request) => {
    if (!isSameOrigin(request) || !analyticsPermitted(request)) return privateJson({error: 'Analytics not enabled.'}, 403);
    const body = await readJsonBody(request, 2048);
    if (!body.ok) return privateJson({error: 'Invalid analytics event.'}, 400);
    const event = browserEvent.safeParse(body.value);
    if (!event.success) return privateJson({error: 'Invalid analytics event.'}, 400);
    try {
      if (!await allow(request, event.data.visitId)) return privateJson({error: 'Too many events.'}, 429);
    } catch {
      return privateJson({error: 'Analytics temporarily unavailable.'}, 503);
    }
    const result = await actions.browser(event.data);
    return privateJson({ok: result.ok}, result.ok ? 202 : 503);
  };
}
