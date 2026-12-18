import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { makeCataloguePopularityReader } from '../src/infrastructure/catalogue';

test('30-day demand reads only paid lines and deduplicates repeated views by SKU and visitor', async () => {
  const urls: URL[] = [];
  const db = createClient('http://127.0.0.1:54321', 'synthetic', {global: {fetch: async input => {
    const url = new URL(String(input)); urls.push(url);
    return Response.json(url.pathname.endsWith('order_items') ? [{sku: 'A', qty: 2}, {sku: 'A', qty: 1}, {sku: 'B', qty: 5}] : [
      {visit_id: 'one', details: {sku: 'A'}}, {visit_id: 'one', details: {sku: 'A'}},
      {visit_id: 'two', details: {sku: 'A'}}, {visit_id: 'one', details: {sku: 'C'}},
    ]);
  }}});
  const result = await makeCataloguePopularityReader(() => db, () => new Date('2026-12-07T00:00:00Z'))();
  assert.deepEqual(result, [{sku: 'A', paidQuantity: 3, visitors: 2}, {sku: 'B', paidQuantity: 5, visitors: 0}, {sku: 'C', paidQuantity: 0, visitors: 1}]);
  const sales = urls.find(url => url.pathname.endsWith('order_items'));
  const views = urls.find(url => url.pathname.endsWith('site_browser_events'));
  assert.equal(sales?.searchParams.get('orders.status'), 'eq.paid');
  assert.deepEqual(sales?.searchParams.getAll('created_at'), ['gte.2026-11-07T00:00:00.000Z', 'lte.2026-12-07T00:00:00.000Z']);
  assert.equal(views?.searchParams.get('name'), 'eq.view_content');
  assert.equal(views?.searchParams.get('details->>sku'), 'not.is.null');
  assert.ok(urls.every(url => url.searchParams.get('order') === 'id.asc'));
  assert.doesNotMatch(JSON.stringify(result), /visit_id|orders|customer/);
});

test('demand reader paginates instead of silently using the first thousand events', async () => {
  let requests = 0;
  const db = createClient('http://127.0.0.1:54321', 'synthetic', {global: {fetch: async input => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('order_items')) return Response.json([]);
    requests++;
    const count = url.searchParams.get('offset') === '0' ? 1000 : 1;
    return Response.json(Array.from({length: count}, (_, i) => ({visit_id: `${requests}-${i}`, details: {sku: 'A'}})));
  }}});
  assert.deepEqual(await makeCataloguePopularityReader(() => db)(), [{sku: 'A', paidQuantity: 0, visitors: 1001}]);
  assert.equal(requests, 2);
});

test('unavailable or malformed analytics never produce fabricated demand', async () => {
  for (const invalid of [false, true]) {
    const db = createClient('http://127.0.0.1:54321', 'synthetic', {global: {fetch: async () => invalid
      ? Response.json([{sku: 'A', qty: -1}]) : Response.json({message: 'private'}, {status: 403})}});
    await assert.rejects(makeCataloguePopularityReader(() => db)());
  }
});
