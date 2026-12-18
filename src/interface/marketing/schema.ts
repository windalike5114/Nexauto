import { z } from 'zod';
import { publicMarketingPath } from '@/src/domain/marketing';

export const marketingEventSchema = z.object({
    name: z.enum(['PageView', 'ViewContent', 'AddToCart', 'InitiateCheckout', 'Purchase', 'FitmentMatched']),
    content_ids: z.array(z.string().regex(/^[A-Za-z0-9][A-Za-z0-9 _./-]{0,99}$/)).max(100).optional(),
    value: z.number().finite().nonnegative().optional(),
    currency: z.literal('NZD').optional(),
    page_path: z.string().max(200).regex(/^\/[A-Za-z0-9/_-]*$/).optional(),
    event_id: z.string().regex(/^(?:purchase_[a-f0-9]{64}|action_[a-f0-9-]{36})$/).optional(),
    content_category: z.enum(['all','wipers','filters','brakes','bulbs','batteries','suspension']).optional(),
    match_count: z.number().int().positive().max(10000).optional(),
}).strict()
    .refine(event => event.name !== 'Purchase' || Boolean(event.event_id && event.currency && event.value !== undefined))
    .refine(event => event.page_path === undefined || publicMarketingPath(event.page_path) !== null)
    .refine(event => event.name !== 'PageView' || (event.value === undefined && event.currency === undefined &&
        event.content_ids === undefined && event.content_category === undefined))
    .refine(event => event.name === 'FitmentMatched'
        ? event.content_category !== undefined && event.match_count !== undefined
        : event.match_count === undefined);

export const frameMessageSchema = z.discriminatedUnion('type', [
    z.object({ type: z.literal('meta-init'), fbclid: z.string().regex(/^[A-Za-z0-9_-]{1,500}$/).optional() }).strict(),
    z.object({ type: z.literal('meta-event'), event: marketingEventSchema }).strict(),
]);

export function isMarketingHost(hostname: string) {
    return hostname === 'nexautoparts.co.nz' || hostname === 'www.nexautoparts.co.nz';
}
