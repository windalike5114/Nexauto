import {type AdminAttentionReason, type AdminFulfilmentSummaryRow, type AdminOrderItemSummary, type AdminOrderRow} from './admin-order-list-types';

const fulfilmentPriority = ["issue", "pending", "selected", "packed", "fulfilled"];

const failedEmailStatuses = new Set(["failed", "failed_retryable", "bounced", "complained"]);

export function aggregateFulfilmentStatus(fulfilments: AdminFulfilmentSummaryRow[]) {
  if (!fulfilments.length) return "unfulfilled";
  for (const status of fulfilmentPriority) {
    if (fulfilments.some((fulfilment) => fulfilment.status === status)) return status;
  }
  return "unknown";
}

export function selectLatestEmail<T extends { updatedAt: string; createdAt: string }>(events: T[]) {
  return [...events].sort((left, right) => {
    const leftTime = Date.parse(left.updatedAt || left.createdAt);
    const rightTime = Date.parse(right.updatedAt || right.createdAt);
    return rightTime - leftTime;
  })[0] ?? null;
}

export function getAttentionReasons(
  order: AdminOrderRow,
  items: AdminOrderItemSummary[],
  fulfilments: AdminFulfilmentSummaryRow[],
  emailStatus: string | undefined,
  stalePendingBefore: string
): AdminAttentionReason[] {
  const reasons: AdminAttentionReason[] = [];
  const requiresWiperFulfilment = items.some((item) => Boolean(item.wiperSetId));

  if (order.status === "paid") {
    if (requiresWiperFulfilment && fulfilments.length === 0) reasons.push("missing_fulfilment");
    if (fulfilments.some((fulfilment) => fulfilment.status === "issue")) reasons.push("fulfilment_issue");
  }

  if (emailStatus && failedEmailStatuses.has(emailStatus)) reasons.push("email_failed");
  if (order.status === "pending" && Date.parse(order.createdAt) < Date.parse(stalePendingBefore)) reasons.push("stale_pending");

  return reasons;
}

