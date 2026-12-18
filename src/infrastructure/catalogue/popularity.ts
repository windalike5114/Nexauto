import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { CataloguePopularity, CatalogueRankingRepository } from '../../domain/catalogue';

const sale = z.object({ sku: z.string().min(1), qty: z.number().int().positive() });
const view = z.object({ visit_id: z.string().min(1), details: z.object({ sku: z.string().min(1) }) });

async function readRows<T>(build: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>, schema: z.ZodType<T>) {
  const rows: T[] = [];
  for (let from = 0; from < 100000; from += 1000) {
    const result = await build(from, from + 999);
    if (result.error) throw new Error('Catalogue popularity unavailable');
    const page = schema.array().max(1000).parse(result.data);
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
  throw new Error('Catalogue popularity exceeds safe bounds');
}

export function makeCataloguePopularityReader(database: () => SupabaseClient, now = () => new Date()): CatalogueRankingRepository['popularity'] {
  return async () => {
    const db = database(), end = now(), since = new Date(end.getTime() - 30 * 86400000).toISOString(), signal = AbortSignal.timeout(1800);
    // Order items are created at payment finalization; refunded orders do not count.
    const [sales, views] = await Promise.all([
      readRows((from, to) => db.from('order_items').select('sku,qty,orders!inner(status)')
        .eq('orders.status', 'paid').gte('created_at', since).lte('created_at', end.toISOString())
        .order('id').range(from, to).abortSignal(signal), sale),
      readRows((from, to) => db.from('site_browser_events').select('visit_id,details')
        .eq('name', 'view_content').not('details->>sku', 'is', null)
        .gte('occurred_at', since).lte('occurred_at', end.toISOString())
        .order('id').range(from, to).abortSignal(signal), view),
    ]);
    const demand = new Map<string, CataloguePopularity>(), visitors = new Map<string, Set<string>>();
    for (const row of sales) {
      const count = demand.get(row.sku) ?? { sku: row.sku, paidQuantity: 0, visitors: 0 };
      demand.set(row.sku, { ...count, paidQuantity: count.paidQuantity + row.qty });
    }
    for (const row of views) {
      const seen = visitors.get(row.details.sku) ?? new Set<string>();
      seen.add(row.visit_id);
      visitors.set(row.details.sku, seen);
    }
    for (const [sku, seen] of visitors) demand.set(sku, { ...demand.get(sku) ?? { sku, paidQuantity: 0 }, visitors: seen.size });
    return [...demand.values()];
  };
}
