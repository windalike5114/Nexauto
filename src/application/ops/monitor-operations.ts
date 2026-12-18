import { healthIssues, type OpsPorts, type OpsReport, type OpsOutcome, type OpsError } from '../../domain/ops';
import type { Result } from '../../domain/result';
async function collect(ports: OpsPorts, day: string): Promise<OpsReport> {
    const [snapshot, cart, catalogue] = await Promise.all([
        ports.snapshot().catch(() => null), ports.probe('/cart').catch(() => 0),
        ports.probe('/api/vehicles/catalog').catch(() => 0),
    ]);
    return { day, test: false, snapshot, issues: healthIssues(snapshot, cart, catalogue) };
}
export function makeOpsMonitor(ports: OpsPorts) {
    return async (test: boolean): Promise<Result<OpsOutcome, OpsError>> => {
        try {
            const day = new Date(ports.now()).toISOString().slice(0, 10);
            const report: OpsReport = test ? { day, test: true, snapshot: null, issues: [] } : await collect(ports, day);
            const key = `ops:v1:${test ? 'test' : 'health'}:${day}`;
            // Storage failure has a fixed message/key, so retries remain provider-idempotent.
            if (!test && report.issues.includes('storage_unavailable')) {
                await ports.send(`ops:v1:storage:${day}`, { day, test: false, snapshot: null, issues: ['storage_unavailable'] });
                return { ok: true, value: 'storage-alert' };
            }
            const claim = await ports.claim(key, report);
            if (!claim)
                return { ok: true, value: 'already-recorded' };
            if (!claim.report.test && claim.report.issues.length === 0)
                return { ok: true, value: 'healthy' };
            const providerId = await ports.send(key, claim.report);
            await ports.finish(key, claim.token, providerId);
            return { ok: true, value: test ? 'test-sent' : 'alert-sent' };
        }
        catch {
            return { ok: false, error: { code: 'OPS_UNAVAILABLE' } };
        }
    };
}
