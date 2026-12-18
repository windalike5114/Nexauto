import type { InventoryMonitorReport } from '../../domain/inventory';
import type { Result } from '../../domain/result';

type Outcome = Result<'healthy' | 'unchanged' | 'notified', { code: 'INVENTORY_MONITOR_UNAVAILABLE' }>;
export function makeInventoryMonitorHandler(deps: { authorize(header: string | null): number; run(): Promise<Outcome> }) {
  return async (request: Request) => {
    const headers = { 'Cache-Control': 'private, no-store' };
    const status = deps.authorize(request.headers.get('authorization'));
    if (status !== 200) return Response.json({ error: 'Inventory monitor unavailable.' }, { status, headers });
    if (request.method !== 'GET' || [...new URL(request.url).searchParams].length) return Response.json({ error: 'Invalid maintenance request.' }, { status: 400, headers });
    try {
      const result = await deps.run();
      return result.ok ? Response.json({ outcome: result.value }, { headers })
        : Response.json({ error: 'Inventory monitor unavailable.' }, { status: 503, headers });
    } catch {
      return Response.json({ error: 'Inventory monitor unavailable.' }, { status: 503, headers });
    }
  };
}
export function inventoryMonitorMessage(report: InventoryMonitorReport) {
  const subject = report.kind === 'recovered' ? 'NexAuto 库存监控已恢复' : 'NexAuto 库存及付款处理告警';
  const lines = [subject, `检查时间（UTC）：${report.checkedAt}`, '检查频率：每分钟；仅在状态变化时通知。',
    report.snapshot ? `超期占用：${report.snapshot.overdueHolds}；待处理付款：${report.snapshot.unresolvedReviews}。（计数上限 1001）` : '库存健康数据暂时不可读取。',
    '请在受控后台核对；本通知不包含客户信息或访问凭据。'];
  return { subject, text: lines.join('\n'), html: `<p>${lines.join('</p><p>')}</p>` };
}
