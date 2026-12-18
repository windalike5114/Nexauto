export type InventoryHealthSnapshot = { overdueHolds: number; unresolvedReviews: number };
export type InventoryHealthIssue = 'expiry-backlog' | 'payment-review';
export type InventoryHealthReport = { snapshot: InventoryHealthSnapshot; issues: InventoryHealthIssue[] };
export interface InventoryHealthRepository { snapshot(): Promise<InventoryHealthSnapshot> }

export function inventoryHealthIssues(snapshot: InventoryHealthSnapshot): InventoryHealthIssue[] {
  const issues: InventoryHealthIssue[] = [];
  if (snapshot.overdueHolds > 0) issues.push('expiry-backlog');
  if (snapshot.unresolvedReviews > 0) issues.push('payment-review');
  return issues;
}
