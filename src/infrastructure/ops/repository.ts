import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { OpsPorts } from '../../domain/ops';
const counts = z.number().int().min(0).max(1001);
const snapshot = z.object({ staleQuota: counts, stuckWebhooks: counts, stuckEmails: counts, waitingLocks: counts }).strict();
const report = z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), test: z.boolean(), snapshot: snapshot.nullable(),
  issues: z.array(z.enum(['storage_unavailable', 'cart_unavailable', 'catalogue_unavailable', 'quota_backlog', 'webhook_backlog', 'email_backlog', 'lock_waiters'])).max(7) }).strict();
export function opsRepository(database: () => SupabaseClient): Pick<OpsPorts, 'snapshot' | 'claim' | 'finish'> {
  async function rpc(name: string, args: Record<string, unknown> = {}) {
    const { data, error } = await database().rpc(name, args).abortSignal(AbortSignal.timeout(10000));
    if (error) throw new Error('Monitor storage unavailable');
    return data;
  }
  return {
    async snapshot() { return snapshot.parse(await rpc('operational_health_snapshot')); },
    async claim(key, value) {
      const data = await rpc('claim_operational_report', { p_key: key, p_report: report.parse(value) });
      return data === null ? null : z.object({ token: z.string().uuid(), report }).strict().parse(data);
    },
    async finish(key, token, providerId) {
      const done = await rpc('finish_operational_report', { p_key: key, p_token: token, p_provider_id: providerId });
      if (done !== true) throw new Error('Monitor acknowledgement unavailable');
    },
  };
}
