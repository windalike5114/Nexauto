import { inventoryHealthIssues, type InventoryHealthRepository, type InventoryHealthReport } from '../../domain/inventory';
import type { Result } from '../../domain/result';

export function makeInventoryHealthReader(repository: InventoryHealthRepository) {
  return async (): Promise<Result<InventoryHealthReport, { code: 'INVENTORY_HEALTH_UNAVAILABLE' }>> => {
    try {
      const snapshot = await repository.snapshot();
      return { ok: true, value: { snapshot, issues: inventoryHealthIssues(snapshot) } };
    } catch {
      return { ok: false, error: { code: 'INVENTORY_HEALTH_UNAVAILABLE' } };
    }
  };
}
