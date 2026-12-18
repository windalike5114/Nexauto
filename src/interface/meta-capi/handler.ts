import {z} from 'zod';
import {isSameOrigin, privateJson, readJsonBody} from '../http';
import type {CapiContext, CapiEvent} from '../../domain/meta-capi';
import type {Result} from '../../domain/result';
import {marketingEventSchema} from '../marketing';
import {publicMarketingPath} from '../../domain/marketing';

const eventSchema = marketingEventSchema.refine(event =>
  ['AddToCart', 'InitiateCheckout', 'ViewContent', 'FitmentMatched', 'PageView'].includes(event.name) &&
  Boolean(event.event_id?.startsWith('action_')) && (event.name === 'PageView' || event.name === 'FitmentMatched' ||
    (event.value !== undefined && event.value <= 1000000 && event.currency === 'NZD' && Boolean(event.content_ids?.length))));
const bodySchema = z.object({
  event: eventSchema,
  path: z.string().max(200).refine(path => path === '/checkout' || publicMarketingPath(path) !== null),
}).strict().refine(body => body.event.name !== 'PageView' || body.event.page_path === body.path);
type Dependencies = {
  enabled: () => boolean;
  context: (request: Request) => CapiContext | null | Promise<CapiContext | null>;
  allow: (request: Request) => Promise<boolean>;
  record: (event: CapiEvent) => Promise<Result<boolean, 'CAPI_UNAVAILABLE'>>;
  now: () => number;
};

export function makeCapiBrowserPost(deps: Dependencies) {
  return async (request: Request) => {
    if (!isSameOrigin(request)) return privateJson({error: 'Invalid origin.'}, 403);
    if (!deps.enabled()) return privateJson({enabled: false}, 202);
    let context: CapiContext | null;
    try { context = await deps.context(request); }
    catch { return privateJson({error: 'Advertising measurement unavailable.'}, 503); }
    if (!context) return privateJson({error: 'Advertising measurement is disabled.'}, 403);
    const body = await readJsonBody(request, 16384);
    const parsed = bodySchema.safeParse(body.ok ? body.value : null);
    if (!parsed.success) return privateJson({error: 'Invalid advertising event.'}, 400);
    try {
      if (!await deps.allow(request)) return privateJson({error: 'Too many requests.'}, 429);
      const event = browserEvent(parsed.data, context, deps.now());
      if (!event) return privateJson({error: 'Invalid advertising event.'}, 400);
      const result = await deps.record(event);
      return privateJson({ok: result.ok}, result.ok ? 202 : 503);
    } catch {
      return privateJson({error: 'Advertising measurement unavailable.'}, 503);
    }
  };
}

function browserEvent(body: z.infer<typeof bodySchema>, context: CapiContext, now: number): CapiEvent | null {
  const event = body.event;
  if ((event.name !== 'AddToCart' && event.name !== 'InitiateCheckout' &&
    event.name !== 'ViewContent' && event.name !== 'FitmentMatched' && event.name !== 'PageView') || !event.event_id) return null;
  return {event_name: event.name, event_id: event.event_id, event_time: Math.floor(now / 1000),
    event_source_url: `https://nexautoparts.co.nz${body.path}`, action_source: 'website', user_data: context.user,
    custom_data: {
      ...(event.value !== undefined ? {value: event.value, currency: 'NZD'} : {}),
      ...(event.content_ids ? {content_ids: event.content_ids} : {}),
      ...(event.content_category ? {content_category: event.content_category} : {}),
      ...(event.match_count ? {match_count: event.match_count} : {}),
    }};
}
