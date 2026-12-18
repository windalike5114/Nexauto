import { z } from 'zod';
import type { InventoryHealthReport } from '../../domain/inventory';
import type { Result } from '../../domain/result';

const response = z.object({ healthy: z.boolean(), overdueHolds: z.number().int().min(0).max(1001), unresolvedReviews: z.number().int().min(0).max(1001), issues: z.array(z.enum(['expiry-backlog', 'payment-review'])).max(2) });
type Dependencies = {
  authorize: (header: string | null) => number;
  run: () => Promise<Result<InventoryHealthReport, { code: 'INVENTORY_HEALTH_UNAVAILABLE' }>>;
};
export function makeInventoryHealthHandler(deps: Dependencies) {
  return async (request: Request) => {
    const headers = { 'Cache-Control': 'private, no-store' };
    const authorized = deps.authorize(request.headers.get('authorization'));
    if (authorized !== 200) return Response.json({ error: 'Inventory health unavailable.' }, { status: authorized, headers });
    if (request.method !== 'GET' || [...new URL(request.url).searchParams].length) return Response.json({ error: 'Invalid maintenance request.' }, { status: 400, headers });
    try {
      const result = await deps.run();
      if (!result.ok) return Response.json({ error: 'Inventory health unavailable.' }, { status: 503, headers });
      const { snapshot, issues } = result.value;
      const body = response.parse({ healthy: issues.length === 0, ...snapshot, issues });
      return Response.json(body, { status: body.healthy ? 200 : 503, headers });
    } catch {
      return Response.json({ error: 'Inventory health unavailable.' }, { status: 503, headers });
    }
  };
}
