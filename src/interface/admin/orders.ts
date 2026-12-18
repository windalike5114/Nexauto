import type {LoadedAdminOrderList} from '@/lib/domain/admin';
import {type AdminEmailStatus, type AdminFulfilmentSummaryRow, type AdminOrderItemSummary, type AdminOrderRow, type AdminVehicleSummaryRow, aggregateFulfilmentStatus, selectLatestEmail, getAttentionReasons} from '@/lib/domain/admin';
import {type AdminOrderListItem, type AdminOrderListResult} from './admin-order-list-types';

export function presentAdminOrderList({query,page,summaries,stalePendingBefore}:LoadedAdminOrderList):AdminOrderListResult {
  const totalPages = Math.max(1, Math.ceil(page.totalItems / query.pageSize));
  return {
    orders: page.rows.map((order) => mapOrderListItem(order, summaries, stalePendingBefore)),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      totalItems: page.totalItems,
      totalPages,
      hasPreviousPage: query.page > 1,
      hasNextPage: query.page < totalPages
    },
    activeFilters: query
  };
}

export function mapOrderListItem(
  order: AdminOrderRow,
  summaries: {
    items: AdminOrderItemSummary[];
    vehicles: AdminVehicleSummaryRow[];
    fulfilments: AdminFulfilmentSummaryRow[];
    emails: Array<{ orderId: string; status: string; updatedAt: string; createdAt: string }>;
  },
  stalePendingBefore: string
): AdminOrderListItem {
  const items = summaries.items.filter((item) => item.orderId === order.id);
  const vehicles = summaries.vehicles.filter((vehicle) => vehicle.orderId === order.id);
  const fulfilments = summaries.fulfilments.filter((fulfilment) => fulfilment.orderId === order.id);
  const email = selectLatestEmail(summaries.emails.filter((event) => event.orderId === order.id));
  const attentionReasons = getAttentionReasons(order, items, fulfilments, email?.status, stalePendingBefore);
  const fulfilmentStatus = aggregateFulfilmentStatus(fulfilments);
  const emailStatus = mapEmailStatus(email?.status);

  return {
    id: order.id,
    orderNumber: order.orderNumber || "Order number pending",
    createdAt: order.createdAt,
    customerName: order.customerName,
    customerEmail: order.email,
    accountType: order.customerProfileId ? "account" : "guest",
    totalMinor: Math.round(order.subtotal * 100),
    currency: order.currency.toUpperCase(),
    orderStatus: order.status,
    paymentStatusLabel: getPaymentStatusLabel(order.status),
    fulfilmentStatus,
    fulfilmentStatusLabel: getFulfilmentStatusLabel(fulfilmentStatus),
    vehicleSummary: getVehicleSummary(vehicles),
    emailStatus,
    emailStatusLabel: getEmailStatusLabel(emailStatus),
    needsAttention: attentionReasons.length > 0,
    attentionReasons,
    detailUrl: `/admin/orders/${order.id}`
  };
}

export function getVehicleSummary(vehicles: AdminVehicleSummaryRow[]) {
  const [first, ...rest] = vehicles;
  if (!first) return "No vehicle recorded";
  const label = `${first.year} ${first.make} ${first.model}`.trim();
  return rest.length ? `${label} +${rest.length} more` : label;
}

export function getPaymentStatusLabel(status: string) {
  const labels: Record<string, string> = {
    pending: "Payment pending",
    paid: "Paid",
    failed: "Payment failed",
    refunded: "Refunded",
    cancelled: "Cancelled"
  };
  return labels[status] ?? "Unknown";
}

export function getFulfilmentStatusLabel(status: string) {
  const labels: Record<string, string> = {
    unfulfilled: "Unfulfilled",
    pending: "Connector selection required",
    selected: "Picking",
    packed: "Packed",
    fulfilled: "Fulfilled",
    issue: "Issue",
    unknown: "Unknown"
  };
  return labels[status] ?? "Unknown";
}

export function getEmailStatusLabel(status: AdminEmailStatus) {
  const labels: Record<AdminEmailStatus, string> = {
    not_recorded: "Not recorded",
    queued: "Queued",
    pending: "Pending",
    sending: "Sending",
    sent: "Sent",
    delivered: "Delivered",
    delayed: "Delayed",
    failed: "Failed",
    failed_retryable: "Retry required",
    bounced: "Bounced",
    complained: "Complained"
  };
  return labels[status];
}

function mapEmailStatus(status: string | undefined): AdminEmailStatus {
  if (!status) return "not_recorded";
  if (isAdminEmailStatus(status)) return status;
  return "not_recorded";
}

function isAdminEmailStatus(status: string): status is AdminEmailStatus {
  return [
    "not_recorded",
    "queued",
    "pending",
    "sending",
    "sent",
    "delivered",
    "delayed",
    "failed",
    "failed_retryable",
    "bounced",
    "complained"
  ].includes(status);
}
