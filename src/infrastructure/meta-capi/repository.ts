import {z} from 'zod';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {CapiRepository} from '../../domain/meta-capi';
import {capiContextSchema, capiEventSchema} from './schema';

const deliveryRows = z.array(z.object({
  payload: capiEventSchema, lease: z.uuid(), attempts: z.number().int().positive(),
}));

export function makeCapiRepository(database: () => SupabaseClient): CapiRepository {
  return {
    async saveContext(orderId, context, eligibility) {
      const {error} = await database().from('meta_capi_contexts')
        .upsert({order_id: orderId, context, eligibility: eligibility ?? (context ? 'permitted' : 'unknown')}, {onConflict: 'order_id', ignoreDuplicates: false})
        .abortSignal(AbortSignal.timeout(2500));
      if (error) throw new Error('CAPI context unavailable');
    },
    async context(orderId) {
      const {data, error} = await database().from('meta_capi_contexts').select('context')
        .eq('order_id', orderId).abortSignal(AbortSignal.timeout(2500)).maybeSingle();
      if (error) throw new Error('CAPI context unavailable');
      return data?.context ? capiContextSchema.parse(data.context) : null;
    },
    async enqueue(event, orderId) {
      const {error} = await database().from('meta_capi_events').upsert({
        event_id: event.event_id, event_name: event.event_name, payload: capiEventSchema.parse(event),
        occurred_at: new Date(event.event_time * 1000).toISOString(),
        ...(orderId ? {order_id: orderId} : {}),
      }, {onConflict: 'event_id', ignoreDuplicates: true}).abortSignal(AbortSignal.timeout(2500));
      if (error) throw new Error('CAPI queue unavailable');
    },
    async claim(limit) {
      const {data, error} = await database().rpc('claim_meta_capi_events', {p_limit: limit});
      if (error) throw new Error('CAPI queue unavailable');
      return deliveryRows.parse(data).map(row => ({event: row.payload, lease: row.lease, attempts: row.attempts}));
    },
    async finish(delivery, result, retryAt) {
      const {error} = await database().from('meta_capi_events').update({
        status: result.ok ? 'sent' : retryAt ? 'pending' : 'failed',
        last_error: result.ok ? null : result.code,
        next_attempt_at: retryAt ? new Date(retryAt).toISOString() : null,
        delivered_at: result.ok ? new Date().toISOString() : null,
        lease: null,
      }).eq('event_id', delivery.event.event_id).eq('lease', delivery.lease);
      if (error) throw new Error('CAPI status unavailable');
    },
  };
}
