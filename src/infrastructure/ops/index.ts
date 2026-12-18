import { createHash, timingSafeEqual } from 'node:crypto';
import type { OpsReport } from '../../domain/ops';
export { opsRepository } from './repository';
export function opsAuthorization(header: string | null, secrets: (string | undefined)[]) {
  const configured = secrets.filter((value): value is string => typeof value === 'string' && value.length >= 32);
  if (configured.length === 0) return 503;
  if (!header?.startsWith('Bearer ') || header.length > 263) return 401;
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return configured.some(secret => timingSafeEqual(digest(secret), digest(header.slice(7)))) ? 200 : 401;
}
export async function opsProbe(path: '/cart' | '/api/vehicles/catalog') {
  const response = await fetch(`https://nexautoparts.co.nz${path}`, { cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(12000) });
  await response.body?.cancel();
  return response.status;
}
const labels = {
  storage_unavailable: '数据库巡检不可用', cart_unavailable: '购物车页面访问异常', catalogue_unavailable: '车型目录访问异常或触发限流',
  quota_backlog: '过期配额积压超过 1000 条', webhook_backlog: '支付回调积压超过 15 分钟', email_backlog: '交易邮件积压超过 15 分钟', lock_waiters: '发现数据库锁等待',
};
export function opsMessage(report: OpsReport) {
  const subject = report.test ? 'NexAuto 生产告警连通性测试（无真实故障）' : 'NexAuto 每日生产巡检异常';
  const lines = [subject, `巡检日期（UTC）：${report.day}`, '检测频率：每天一次；无法提供实时故障告警。',
    ...(report.test ? ['这是已授权的测试邮件，不表示网站发生故障。'] : report.issues.map(issue => labels[issue])),
    ...(report.snapshot ? [`过期配额：${report.snapshot.staleQuota}；支付回调积压：${report.snapshot.stuckWebhooks}；邮件积压：${report.snapshot.stuckEmails}；锁等待：${report.snapshot.waitingLocks}。（计数最多显示 1001）`] : []),
    '请在受控管理后台核查；本邮件不包含客户资料或访问凭据。'];
  const text = lines.join('\n');
  return { subject, text, html: `<p>${lines.join('</p><p>')}</p>` };
}
