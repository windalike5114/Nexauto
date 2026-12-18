import {type AdminEmailStatus, type AdminOrderListQuery, type AdminAttentionReason} from '@/lib/domain/admin';

export type AdminOrderListItem = {
  id: string;
  orderNumber: string;
  createdAt: string;
  customerName: string | null;
  customerEmail: string | null;
  accountType: "guest" | "account";
  totalMinor: number;
  currency: string;
  orderStatus: string;
  paymentStatusLabel: string;
  fulfilmentStatus: string;
  fulfilmentStatusLabel: string;
  vehicleSummary: string;
  emailStatus: AdminEmailStatus;
  emailStatusLabel: string;
  needsAttention: boolean;
  attentionReasons: AdminAttentionReason[];
  detailUrl: string;
};

export type AdminOrderListPagination = {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
};

export type AdminOrderListResult = {
  orders: AdminOrderListItem[];
  pagination: AdminOrderListPagination;
  activeFilters: AdminOrderListQuery;
};
