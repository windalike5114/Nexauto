import assert from 'node:assert/strict';
import test from 'node:test';
import {summarizeRecentOrders} from '@/src/interface/admin-dashboard';

test('admin overview includes only paid orders from the Auckland day boundary in the subtotal', () => {
  const summary = summarizeRecentOrders([
    {createdAt: '2026-11-13T10:59:59Z', status: 'paid', subtotal: 89, fulfillment: {connectorStatus: 'pending'}},
    {createdAt: '2026-11-13T11:00:00Z', status: 'paid', subtotal: 53.40, fulfillment: null},
    {createdAt: '2026-11-13T12:20:00Z', status: 'paid', subtotal: 17.55, fulfillment: null},
    {createdAt: '2026-11-13T12:21:00Z', status: 'pending', subtotal: 89, fulfillment: {connectorStatus: 'pending'}},
    {createdAt: '2026-11-13T12:22:00Z', status: 'failed', subtotal: 89, fulfillment: null},
    {createdAt: '2026-11-13T12:23:00Z', status: 'refunded', subtotal: 89, fulfillment: null},
  ], new Date('2026-11-13T12:30:00Z'));

  assert.match(summary.today, /14 November 2026/);
  assert.equal(summary.paidToday, 2);
  assert.equal(summary.paidTodayTotal, 70.95);
  assert.equal(summary.awaitingFulfilment, 1);
});
