import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { FollowupRepository } from '@/src/domain/checkout-followup';
export { isLiveUnpaidCheckout, readFollowupCheckout } from './payment';

const candidatesSchema = z.array(z.object({
  order_id: z.uuid(), session_id: z.string().startsWith('cs_live_'), reminder_stage: z.enum(['30m', '1h']),
}));
const claimSchema = z.object({ email: z.email(), unsubscribe_token: z.uuid() });

export function makeFollowupRepository(db: () => SupabaseClient): FollowupRepository {
  return {
    async candidates() {
      const { data, error } = await db().rpc('checkout_followup_candidates');
      if (error) throw new Error('Checkout follow-up query unavailable');
      return candidatesSchema.parse(data).map(row => ({ orderId: row.order_id, sessionId: row.session_id, stage: row.reminder_stage }));
    },
    async claim(orderId, stage) {
      const { data, error } = await db().rpc('claim_checkout_followup', { target_order: orderId, target_stage: stage }).maybeSingle();
      if (error) throw new Error('Checkout follow-up claim unavailable');
      if (!data) return null;
      const row = claimSchema.parse(data);
      return { email: row.email, unsubscribeToken: row.unsubscribe_token };
    },
    async markSent(orderId, stage) {
      const { error } = await db().from('checkout_followup_deliveries')
        .update({ sent_at: new Date().toISOString() }).eq('order_id', orderId).eq('reminder_stage', stage);
      if (error) throw new Error('Checkout follow-up status unavailable');
    },
  };
}

export async function unsubscribeFollowup(db: SupabaseClient, token: string) {
  const { error } = await db.from('checkout_followup_deliveries')
    .update({ unsubscribed_at: new Date().toISOString() }).eq('unsubscribe_token', token).is('unsubscribed_at', null);
  if (error) throw new Error('Unsubscribe unavailable');
}

