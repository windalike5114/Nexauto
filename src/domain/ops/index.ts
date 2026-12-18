export type HealthSnapshot = { staleQuota: number; stuckWebhooks: number; stuckEmails: number; waitingLocks: number };
export type OpsIssue = 'storage_unavailable' | 'cart_unavailable' | 'catalogue_unavailable' | 'quota_backlog' | 'webhook_backlog' | 'email_backlog' | 'lock_waiters';
export type OpsReport = { day: string; test: boolean; issues: OpsIssue[]; snapshot: HealthSnapshot | null };
export type OpsClaim = { token: string; report: OpsReport } | null;
export type OpsPorts = {
  now: () => number;
  snapshot: () => Promise<HealthSnapshot>;
  probe: (path: '/cart' | '/api/vehicles/catalog') => Promise<number>;
  claim: (key: string, report: OpsReport) => Promise<OpsClaim>;
  finish: (key: string, token: string, providerId: string) => Promise<void>;
  send: (key: string, report: OpsReport) => Promise<string>;
};
export function healthIssues(snapshot: HealthSnapshot | null, cart: number, catalogue: number): OpsIssue[] {
  const issues: OpsIssue[] = [];
  if (snapshot === null) issues.push('storage_unavailable');
  if (cart !== 200) issues.push('cart_unavailable');
  if (catalogue !== 200) issues.push('catalogue_unavailable');
  if (snapshot && snapshot.staleQuota > 1000) issues.push('quota_backlog');
  if (snapshot && snapshot.stuckWebhooks > 0) issues.push('webhook_backlog');
  if (snapshot && snapshot.stuckEmails > 0) issues.push('email_backlog');
  if (snapshot && snapshot.waitingLocks > 0) issues.push('lock_waiters');
  return issues;
}
export type OpsOutcome='storage-alert'|'already-recorded'|'healthy'|'test-sent'|'alert-sent';
export type OpsError={code:'OPS_UNAVAILABLE'};
