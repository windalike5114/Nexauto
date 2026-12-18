import { z } from 'zod';
import { CheckoutShippingAddressSchema } from '../commerce-validation';
export const savedDeliveryChangeSchema = z.object({
  orderId: z.uuid(), revision: z.number().int().nonnegative().max(2147483647), shippingAddress: CheckoutShippingAddressSchema,
}).strict();
export const savedCheckoutSummarySchema = z.object({
  orderId: z.uuid(), email: z.email(), shippingAddress: CheckoutShippingAddressSchema,
  deliveryRevision: z.number().int().nonnegative(), totalMinor: z.number().int().nonnegative(),
  items: z.array(z.object({ name: z.string().min(1), quantity: z.number().int().positive(),
    lineTotalMinor: z.number().int().nonnegative(), imageUrl: z.url().startsWith('https://').nullable() })).min(1).max(100),
}).strict();
export type SavedCheckoutSummary = z.infer<typeof savedCheckoutSummarySchema>;
