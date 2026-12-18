import {z} from 'zod';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {CheckoutProgressRepository} from '../../domain/checkout-progress';

const addy = z.object({id: z.string().regex(/^[1-9]\d{0,14}$/), dpid: z.string().nullable(), linzId: z.string().nullable(),
  unit: z.string().max(160), floor: z.string().max(160), building: z.string().max(160), ruralDelivery: z.string().max(160),
  isPostal: z.boolean(), type: z.string().max(160)});
const address = z.object({recipientName: z.string(), phone: z.string(), line1: z.string(), line2: z.string().optional(),
  suburb: z.string().optional(), city: z.string(), region: z.string().optional(), postcode: z.string(), country: z.literal('NZ'),
  source: z.enum(['manual', 'saved', 'geoapify', 'addy']).optional(), addy: addy.optional(), formatted: z.string().optional(),
  placeId: z.string().optional(), deliveryNotes: z.string().optional(),
  addressType: z.enum(['residential', 'commercial']).optional(), signatureRequired: z.boolean().optional()});
const item=z.object({sku:z.string(),name:z.string(),qty:z.number().int().positive(),reference:z.object({productId:z.string(),variantId:z.string(),category:z.string(),
  lineId:z.string().optional(),vehicleSelection:z.string().optional()}).optional()});
const progress = z.object({email: z.email(), items: z.array(item),
  delivery: z.object({billingAddress: address, shippingAddress: address, hasDifferentShippingAddress: z.boolean()}).nullable(),
  revision: z.number().int().positive(), updated_at: z.iso.datetime({offset: true}),
  expires_at: z.iso.datetime({offset: true}), order_id: z.uuid().nullable()});
const columns = 'email,items,delivery,revision,updated_at,expires_at,order_id';

function decode(value: unknown) {
  const row = progress.parse(value);
  return {email: row.email, items: row.items, delivery: row.delivery, revision: row.revision,
    updatedAt: row.updated_at, expiresAt: row.expires_at, orderId: row.order_id};
}
export {decode as decodeCheckoutProgress};

export function makeCheckoutProgressRepository(database: () => SupabaseClient): CheckoutProgressRepository {
  return {
    async read(subject) {
      const {data, error} = await database().from('checkout_progress').select(columns)
        .eq('subject_hash', subject).is('order_id', null).gt('expires_at', new Date().toISOString()).abortSignal(AbortSignal.timeout(3000)).maybeSingle();
      if (error) throw new Error('Checkout progress unavailable');
      return data ? decode(data) : null;
    },
    async save(subject, input) {
      const {data, error} = await database().rpc('save_checkout_progress', {p_subject: subject,
        p_revision: input.revision, p_email: input.email, p_items: input.items, p_delivery: input.delivery}).abortSignal(AbortSignal.timeout(3000));
      if (error) throw new Error('Checkout progress unavailable');
      return data ? decode(data) : null;
    },
    async submitted(subject, revision, orderId) {
      const {error} = await database().from('checkout_progress').update({order_id: orderId})
        .eq('subject_hash', subject).eq('revision', revision).is('order_id', null).gt('expires_at', new Date().toISOString()).abortSignal(AbortSignal.timeout(1800));
      if (error) throw new Error('Checkout progress unavailable');
    },
    async unfinished() {
      const {data, error} = await database().from('checkout_progress').select(columns)
        .is('order_id', null).gt('expires_at', new Date().toISOString()).order('updated_at', {ascending: false}).limit(100).abortSignal(AbortSignal.timeout(3000));
      if (error) throw new Error('Checkout progress unavailable');
      return z.array(z.unknown()).parse(data).map(decode);
    },
  };
}
