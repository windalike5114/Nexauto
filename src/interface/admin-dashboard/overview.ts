import type {AdminOrder} from '../../domain/admin-dashboard';

const nzDay = new Intl.DateTimeFormat('en-NZ', {timeZone:'Pacific/Auckland', dateStyle:'full'});

type RecentOrder = Pick<AdminOrder, 'createdAt' | 'status' | 'subtotal'> & {
  fulfillment: Pick<NonNullable<AdminOrder['fulfillment']>, 'connectorStatus'> | null;
};

export function summarizeRecentOrders(orders: readonly RecentOrder[], now: Date) {
  const today = nzDay.format(now);
  const createdToday = orders.filter(order => {
    const createdAt = Date.parse(order.createdAt);
    return Number.isFinite(createdAt) && nzDay.format(createdAt) === today;
  });
  const paidToday = createdToday.filter(order => order.status === 'paid');
  return {
    today,
    paidToday: paidToday.length,
    paidTodayTotal: paidToday.reduce((total, order) => total + Math.round(order.subtotal * 100), 0) / 100,
    awaitingFulfilment: orders.filter(order => order.status === 'paid' && order.fulfillment?.connectorStatus === 'pending').length,
  };
}
