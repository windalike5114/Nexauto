import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { InventoryMonitorRepository } from '../../domain/inventory';

const count = z.number().int().min(0).max(1001);
const report = z.object({ kind: z.enum(['healthy', 'alert', 'unavailable', 'recovered']), checkedAt: z.iso.datetime(),
  snapshot: z.object({ overdueHolds: count, unresolvedReviews: count }).nullable() }).strict();
const claim = z.object({ key: z.string().uuid(), token: z.string().uuid(), report }).strict();
export function makeInventoryMonitorRepository(database: () => SupabaseClient): InventoryMonitorRepository {
  async function rpc(name: string, args: Record<string, unknown>) {
    const { data, error } = await database().rpc(name, args).abortSignal(AbortSignal.timeout(10000));
    if (error) throw new Error('Inventory monitor storage unavailable');
    return data;
  }
  return {
    async claim(input) {
      const result = await rpc('claim_inventory_monitor_report', { p_report: report.parse(input) });
      return result === null ? null : claim.parse(result);
    },
    async finish(key, token, providerId) {
      if (await rpc('finish_inventory_monitor_report', { p_key: key, p_token: token, p_provider_id: providerId }) !== true) {
        throw new Error('Inventory monitor acknowledgement unavailable');
      }
    },
  };
}
