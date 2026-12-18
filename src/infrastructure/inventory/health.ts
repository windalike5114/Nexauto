import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { InventoryHealthRepository } from '../../domain/inventory';

const snapshot = z.object({ overdueHolds: z.number().int().min(0).max(1001), unresolvedReviews: z.number().int().min(0).max(1001) });
export function makeInventoryHealthRepository(database: () => SupabaseClient): InventoryHealthRepository {
  return {
    async snapshot() {
      const { data, error } = await database().rpc('inventory_health_snapshot');
      if (error) throw new Error('Inventory health storage unavailable');
      return snapshot.parse(data);
    },
  };
}
