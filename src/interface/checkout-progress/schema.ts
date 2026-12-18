import {z} from 'zod';
import type {CartItem} from '../../domain/storefront';
import type {CheckoutProgressItem} from '../../domain/checkout-progress';
import {CheckoutShippingAddressSchema,decodeCartSelection} from '../commerce-validation';

export const progressEmail = z.string().trim().max(254).pipe(z.email());
const MAX_PROGRESS_LINE_ID = 300;

export function toProgressItem(item: CartItem): CheckoutProgressItem {
  const {sku, name, qty, productId, variantId, category, lineId, attributes} = item;
  const vehicleSelection = attributes.vehicle_selection;
  // Cart keys can include every vehicle attribute. Never truncate them into colliding IDs.
  return {sku, name, qty, reference: {productId, variantId, category,
    ...(typeof lineId === 'string' && lineId.length <= MAX_PROGRESS_LINE_ID ? {lineId} : {}),
    ...(typeof vehicleSelection === 'string' ? {vehicleSelection} : {})}};
}

const progressItem = z.object({sku: z.string().trim().min(1).max(100), name: z.string().trim().min(1).max(300),
  qty: z.number().int().min(1).max(99), reference: z.object({productId:z.string().min(1).max(120),variantId:z.string().min(1).max(120),
    category:z.string().min(1).max(80),lineId:z.string().max(MAX_PROGRESS_LINE_ID).optional(),
    vehicleSelection:z.string().max(20000).refine(value=>decodeCartSelection(value)!==null).optional()}).strict().optional()}).strict();
export const progressInput = z.object({
  email: progressEmail,
  items: z.array(progressItem).min(1).max(100),
  delivery: z.object({billingAddress: CheckoutShippingAddressSchema, shippingAddress: CheckoutShippingAddressSchema,
    hasDifferentShippingAddress: z.boolean()}).strict().nullable(),
  revision: z.number().int().nonnegative(),
}).strict();
export const progressSchema = progressInput.extend({
  revision: z.number().int().positive(), updatedAt: z.iso.datetime({offset: true}),
  expiresAt: z.iso.datetime({offset: true}), orderId: z.uuid().nullable(),
});
