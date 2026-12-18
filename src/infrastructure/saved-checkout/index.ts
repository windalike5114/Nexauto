import { createHash, randomBytes } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { CheckoutShippingAddress } from '@/lib/domain/checkout';
import type { FollowupCandidate } from '@/src/domain/checkout-followup';
import type { SavedCheckoutRepository, SavedDeliveryRepository } from '@/src/domain/saved-checkout';

const orderSchema = z.object({ order_id: z.uuid(), email: z.email(), session_id: z.string().startsWith('cs_live_'),
  reminder_stage: z.enum(['30m', '1h']), shipping_address: z.unknown(), delivery_revision: z.number().int().nonnegative() });
export const savedCheckoutTokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

export async function createSavedCheckoutLink(database: SupabaseClient, siteUrl: string, candidate: FollowupCandidate, expiresAt: number) {
  const token = randomBytes(32).toString('base64url');
  const { data, error } = await database.from('checkout_followup_deliveries')
    .update({ checkout_link_hash: savedCheckoutTokenHash(token), checkout_link_expires_at: new Date(expiresAt).toISOString() })
    .eq('order_id', candidate.orderId).eq('reminder_stage', candidate.stage).is('sent_at', null)
    .select('order_id').maybeSingle();
  if (error || !data) throw new Error('Saved checkout link unavailable');
  const url = new URL('/checkout/return', siteUrl);
  url.searchParams.set('token', token);
  return url.href;
}

export function makeSavedCheckoutRepository(database: () => SupabaseClient, address: (value: unknown) => CheckoutShippingAddress): SavedCheckoutRepository {
  return { async find(tokenHash, now) {
    const { data, error } = await database().rpc('saved_checkout_details', {
      target_hash: tokenHash, target_time: new Date(now).toISOString(),
    }).maybeSingle();
    if (error) throw new Error('Saved checkout unavailable');
    if (!data) return null;
    const row = orderSchema.parse(data);
    return { orderId: row.order_id, sessionId: row.session_id, stage: row.reminder_stage,
      email: row.email, shippingAddress: address(row.shipping_address), deliveryRevision: row.delivery_revision };
  } };
}

export function makeSavedDeliveryRepository(database: () => SupabaseClient): SavedDeliveryRepository {
  return { async save(tokenHash, change) {
    const { data, error } = await database().rpc('save_saved_checkout_delivery', {
      target_hash: tokenHash, target_order: change.orderId, expected_revision: change.revision, target_address: change.shippingAddress,
    });
    if (error) throw new Error('Saved checkout delivery unavailable');
    return z.enum(['saved', 'conflict', 'unavailable']).parse(data);
  } };
}
