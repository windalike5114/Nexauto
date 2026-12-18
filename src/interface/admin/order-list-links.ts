import type {AdminOrderListQuery} from '@/lib/domain/admin';
import {parseAdminOrderListQuery} from './query';

export const adminOrdersHref = '/admin?tab=orders';

export function buildPageHref(query: AdminOrderListQuery, page = query.page) {
  const params = new URLSearchParams({page: String(Math.max(1, page))});
  if (query.search) params.set('search', query.search);
  if (query.orderStatus) params.set('orderStatus', query.orderStatus);
  if (query.fulfilmentStatus) params.set('fulfilmentStatus', query.fulfilmentStatus);
  if (query.emailStatus) params.set('emailStatus', query.emailStatus);
  if (query.needsAttention) params.set('needsAttention', 'true');
  if (query.dateFrom) params.set('dateFrom', query.dateFrom.slice(0, 10));
  if (query.dateTo) params.set('dateTo', query.dateTo.slice(0, 10));
  if (query.pageSize !== 25) params.set('pageSize', String(query.pageSize));
  if (query.sort !== 'order_desc') params.set('sort', query.sort);
  return `${adminOrdersHref}&${params}`;
}

export function buildOrderDetailHref(detailPath: string, query: AdminOrderListQuery) {
  const params = new URLSearchParams({list: buildPageHref(query).split('?')[1] ?? ''});
  return `${detailPath}?${params}`;
}

export function orderListReturnHref(value: unknown) {
  if (typeof value !== 'string' || value.length > 1000) return adminOrdersHref;
  const filters = Object.fromEntries(new URLSearchParams(value));
  if (filters.tab !== 'orders') return adminOrdersHref;
  return buildPageHref(parseAdminOrderListQuery(filters));
}
