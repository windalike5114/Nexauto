import { z } from 'zod';

export const commercialRows = z.array(z.object({
  id: z.string().uuid(), product_id: z.string().uuid(), sku: z.string().regex(/^(?:NBP|NOF)\d{4}$/),
  price: z.union([z.number(), z.string().regex(/^\d+(?:\.\d+)?$/).transform(Number)]).pipe(z.number().nonnegative().finite()),
  stock: z.number().int().nonnegative(), active: z.boolean(),
  attributes: z.record(z.string(), z.union([z.string(), z.number().finite(), z.boolean()])).default({}),
  products: z.object({ id: z.string().uuid(), name: z.string(), category_slug: z.enum(['filter', 'brake-pad']),
    active: z.boolean(), visibility_status: z.enum(['internal','public','archived']), content_status: z.enum(['generated','review','approved','rejected']), commerce_status: z.enum(['catalog_only','enquiry','active','unavailable','discontinued']), checkout_enabled: z.boolean() }),
}));
