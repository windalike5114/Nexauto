import type { InventoryMonitorPorts, InventoryMonitorReport } from '../../domain/inventory';
import type { Result } from '../../domain/result';

export function makeInventoryMonitor(ports: InventoryMonitorPorts) {
  return async (): Promise<Result<'healthy' | 'unchanged' | 'notified', { code: 'INVENTORY_MONITOR_UNAVAILABLE' }>> => {
    try {
      const snapshot = await ports.snapshot().catch(() => null);
      const report: InventoryMonitorReport = {
        checkedAt: new Date(ports.now()).toISOString(), snapshot,
        kind: snapshot === null ? 'unavailable' : snapshot.overdueHolds || snapshot.unresolvedReviews ? 'alert' : 'healthy',
      };
      const claim = await ports.claim(report);
      if (!claim) return { ok: true, value: report.kind === 'healthy' ? 'healthy' : 'unchanged' };
      const providerId = await ports.send(claim.key, claim.report);
      await ports.finish(claim.key, claim.token, providerId);
      return { ok: true, value: 'notified' };
    } catch {
      return { ok: false, error: { code: 'INVENTORY_MONITOR_UNAVAILABLE' } };
    }
  };
}
