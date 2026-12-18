import { z } from 'zod';

export const refreshRequest = z.strictObject({ lines: z.array(z.strictObject({
  productId:z.string().min(1).max(100), variantId:z.string().min(1).max(100), qty:z.number().int().min(1).max(99),
  sku:z.string().max(64).optional(),
})).max(100) });
export const refreshResponse = z.object({ lines:z.array(z.object({
  index:z.number().int().nonnegative(), managed:z.boolean(), available:z.boolean(),
  item:z.object({productId:z.string(),variantId:z.string(),sku:z.string(),name:z.string(),category:z.enum(['filter','brake-pad']),price:z.number().positive().finite(),compareAtPrice:z.number().finite().nullable().optional(),regularPrice:z.number().finite().optional()}).optional(),
})).max(100) });
