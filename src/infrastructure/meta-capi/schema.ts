import {z} from 'zod';

const cookieId = z.string().regex(/^fb\.\d\.\d{13}\.[A-Za-z0-9_-]{1,500}$/);
export const capiContextSchema = z.object({
  basis: z.enum(['explicit', 'nz_default']).optional(),
  user: z.object({
    client_user_agent: z.string().min(1).max(1024),
    client_ip_address: z.string().max(64).optional(),
    fbp: cookieId.optional(), fbc: cookieId.optional(),
    em: z.array(z.string().regex(/^[a-f0-9]{64}$/)).max(1).optional(),
    ph: z.array(z.string().regex(/^[a-f0-9]{64}$/)).max(1).optional(),
  }).strict(),
  contentIds: z.array(z.string().regex(/^[A-Za-z0-9][A-Za-z0-9 _./-]{0,99}$/)).max(100).optional(),
}).strict();

export const capiEventSchema = z.object({
  event_name: z.enum(['Purchase', 'InitiateCheckout', 'AddToCart', 'ViewContent', 'FitmentMatched', 'PageView']),
  event_id: z.string().regex(/^(?:purchase_[a-f0-9]{64}|action_[a-f0-9-]{36})$/),
  event_time: z.number().int().positive(),
  event_source_url: z.url().refine(value => {
    const url = new URL(value);
    return url.protocol === 'https:' && ['nexautoparts.co.nz', 'www.nexautoparts.co.nz'].includes(url.hostname) &&
      !url.search && !url.hash && !url.username && !url.password;
  }),
  action_source: z.literal('website'),
  user_data: capiContextSchema.shape.user,
  custom_data: z.object({
    value: z.number().finite().nonnegative().max(1000000).optional(),
    currency: z.literal('NZD').optional(),
    content_ids: z.array(z.string().regex(/^[A-Za-z0-9][A-Za-z0-9 _./-]{0,99}$/)).max(100).optional(),
    content_category: z.enum(['all','wipers','filters','brakes','bulbs','batteries','suspension']).optional(),
    match_count: z.number().int().positive().max(10000).optional(),
  }).strict(),
}).strict().refine(event => event.event_name === 'PageView' ? Object.keys(event.custom_data).length === 0 : event.event_name === 'FitmentMatched'
  ? event.custom_data.match_count !== undefined && event.custom_data.content_category !== undefined
  : event.custom_data.value !== undefined && event.custom_data.currency === 'NZD');
