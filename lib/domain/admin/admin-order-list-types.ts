import type {AdminAccessContext} from './admin-access.types';

export const adminOrderStatuses:readonly ["pending", "paid", "cancelled", "refunded", "failed"] = ["pending", "paid", "cancelled", "refunded", "failed"];

export const adminFulfilmentStatuses:readonly ["pending", "selected", "packed", "fulfilled", "issue"] = ["pending", "selected", "packed", "fulfilled", "issue"];

export const adminEmailStatuses:readonly ["not_recorded", "queued", "pending", "sending", "sent", "delivered", "delayed", "failed", "failed_retryable", "bounced", "complained"] = ["not_recorded", "queued", "pending", "sending", "sent", "delivered", "delayed", "failed", "failed_retryable", "bounced", "complained"];

export const adminOrderSorts:readonly ["order_desc", "order_asc", "created_desc", "created_asc"] = ["order_desc", "order_asc", "created_desc", "created_asc"];

export type AdminOrderStatus = (typeof adminOrderStatuses)[number];

export type AdminFulfilmentStatus = (typeof adminFulfilmentStatuses)[number];

export type AdminEmailStatus = (typeof adminEmailStatuses)[number];

export type AdminOrderSort = (typeof adminOrderSorts)[number];

export type AdminOrderListQuery = {
  search?: string;
  orderStatus?: AdminOrderStatus;
  fulfilmentStatus?: AdminFulfilmentStatus;
  emailStatus?: AdminEmailStatus;
  needsAttention?: boolean;
  dateFrom?: string;
  dateTo?: string;
  page: number;
  pageSize: number;
  sort: AdminOrderSort;
};

export type AdminAttentionReason =
  | "fulfilment_issue"
  | "missing_fulfilment"
  | "email_failed"
  | "stale_pending";

export type AdminOrderListRepository = {
  listOrders(input: {
    query: AdminOrderListQuery;
    context: AdminAccessContext;
    attentionOrderIds?: string[];
    fulfilmentOrderIds?: string[];
  }): Promise<AdminOrderPageRows>;
  listAttentionOrderIds(input: { stalePendingBefore: string }): Promise<Set<string>>;
  listPageSummaries(orderIds: string[]): Promise<AdminOrderListSummaries>;
};

export type AdminOrderPageRows = {
  rows: AdminOrderRow[];
  totalItems: number;
};

export type AdminOrderRow = {
  id: string;
  orderNumber: string;
  email: string | null;
  customerName: string | null;
  customerProfileId: string | null;
  subtotal: number;
  currency: string;
  status: string;
  createdAt: string;
};

export type AdminOrderItemSummary = {
  orderId: string;
  sku: string;
  wiperSetId: string | null;
};

export type AdminVehicleSummaryRow = {
  orderId: string;
  make: string;
  model: string;
  year: number;
};

export type AdminFulfilmentSummaryRow = {
  orderId: string;
  status: string;
  driverLengthIn: number | null;
  passengerLengthIn: number | null;
  rearLengthIn: number | null;
  driverConnector: string | null;
  passengerConnector: string | null;
  rearConnector: string | null;
};

export type AdminEmailSummaryRow = {
  orderId: string;
  status: string;
  updatedAt: string;
  createdAt: string;
};

export type AdminOrderListSummaries = {
  items: AdminOrderItemSummary[];
  vehicles: AdminVehicleSummaryRow[];
  fulfilments: AdminFulfilmentSummaryRow[];
  emails: AdminEmailSummaryRow[];
};

export const adminPendingStaleAfterHours = 24;
