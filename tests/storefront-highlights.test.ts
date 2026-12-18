import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {availableHighlightsFirst, highlightWiperIds, type HighlightIndex, type StorefrontHighlightRepository} from '@/src/domain/storefront-highlights';
import {makeReadStorefrontHighlights} from '@/src/application/storefront-highlights';
import {makeHighlightIndex} from '@/src/infrastructure/storefront-highlights';
import {makeAdminWrite} from '@/src/application/admin-write';
import type {Product, WiperSet} from '@/src/domain/storefront';

const index: HighlightIndex = {
  wipers: Array.from({length: 12}, (_, i) => ({id: `wiper-${i}`, sku: i === 10 ? 'WPFP1824' : `WPFP${i}`})),
  filters: Array.from({length: 20}, (_, i) => `NOF${i}`),
  brakes: Array.from({length: 20}, (_, i) => `NBP${i}`),
};
function product(sku: string): Product {
  return {id: sku, slug: sku, name: sku, category: 'filter', price: 10, description: '', images: [], active: true,
    detailSections: [], videoUrl: null, visibilityStatus: 'public', contentStatus: 'approved',
    commerceStatus: 'active', checkoutEnabled: true, purchasable: true};
}
function wiper(id: string, stock = 2): WiperSet {
  return {id, sku: 'WPFP1824', slug: id, name: id, setType: 'front_pair', driverLengthIn: 24,
    passengerLengthIn: 18, rearLengthIn: null, price: 53.4, compareAtPrice: 89, active: true,
    commerceStatus: 'active', checkoutEnabled: true, purchasable: stock > 0, inventoryQuantity: stock};
}
function repository(overrides: Partial<StorefrontHighlightRepository> = {}): StorefrontHighlightRepository {
  return {index: async () => index, wipers: async ids => ids.map(id => wiper(id)).reverse(),
    filters: async skus => skus.map(product), brakes: async skus => skus.map(product),
    bulbs: async () => [product('bulb')], ...overrides};
}

test('highlight selection bounds public reads and retains preferred home wipers', async () => {
  assert.deepEqual(highlightWiperIds(index, true), index.wipers.map(row => row.id));
  assert.equal(highlightWiperIds(index, false)[0], 'wiper-10');
  assert.equal(highlightWiperIds(index, false).length, 6);
  assert.deepEqual(highlightWiperIds({wipers: [], filters: [], brakes: []}, false), []);
  const reads: number[] = [];
  const result = await makeReadStorefrontHighlights(repository({filters: async skus => {
    reads.push(skus.length); return skus.map(product);
  }, brakes: async skus => {reads.push(skus.length); return skus.map(product);},
  bulbs: async () => [product('NBL5001')]}))(true);
  assert(result.ok);
  assert.deepEqual(reads, [8, 8]);
  assert.equal(result.value.products[0]?.id,'NBL5001');
  assert.deepEqual(result.value.wiperSets.map(row => row.id), highlightWiperIds(index, true).slice(0, 8));
});

test('availability ordering is stable, preserves input and treats unknown stock separately from zero', () => {
  const rows = [
    {id: 'zero', purchasable: true, inventoryQuantity: 0},
    {id: 'available', purchasable: true, inventoryQuantity: 2},
    {id: 'disabled', purchasable: false, inventoryQuantity: 4},
    {id: 'untracked', purchasable: true, inventoryQuantity: null},
    {id: 'unspecified'},
  ];
  assert.deepEqual(availableHighlightsFirst(rows).map(row => row.id), ['available', 'untracked', 'unspecified', 'zero', 'disabled']);
  assert.equal(rows[0]?.id, 'zero');
  assert.deepEqual(availableHighlightsFirst([]), []);
});

test('campaign fills visible cards from live availability before limiting to eight', async () => {
  let restored = false;
  const read = makeReadStorefrontHighlights(repository({
    wipers: async ids => ids.map((id, position) => wiper(id, restored || position >= 8 ? 2 : 0)).reverse(),
    bulbs: async () => [{...product('sold-out-bulb'), purchasable: false}, product('available-bulb')],
  }));
  const result = await read(true);
  assert(result.ok);
  assert.deepEqual(result.value.wiperSets.map(row => row.id), ['wiper-8', 'wiper-9', 'wiper-10', 'wiper-11', 'wiper-0', 'wiper-1', 'wiper-2', 'wiper-3']);
  assert.equal(result.value.products[0]?.id, 'available-bulb');
  restored = true;
  const refreshed = await read(true);
  assert(refreshed.ok);
  assert.deepEqual(refreshed.value.wiperSets.map(row => row.id), index.wipers.slice(0, 8).map(row => row.id));
});

test('cached selection identities never cache price, stock or campaign presentation', async () => {
  let price = 10, stock = 2;
  const read = makeReadStorefrontHighlights(repository({
    filters: async skus => skus.map(sku => ({...product(sku), price})),
    wipers: async ids => ids.map(id => wiper(id, stock)),
  }));
  const first = await read(false); assert(first.ok);
  assert.equal(first.value.products[1]?.price, 10);
  price = 12; stock = 0;
  const second = await read(false); assert(second.ok);
  assert.equal(second.value.products[1]?.price, 12);
  assert.equal(second.value.wiperSets[0]?.purchasable, false);
  for (const broken of [{index: async () => {throw Error('private');}},
    {filters: async () => {throw Error('private');}}]) {
    assert.deepEqual(await makeReadStorefrontHighlights(repository(broken))(true), {ok: false, error: 'HIGHLIGHTS_UNAVAILABLE'});
  }
});

test('highlight index caches only validated public identities and filters unsupported lengths', async () => {
  let mode = 'valid';
  const urls: URL[] = [];
  const db = createClient('http://127.0.0.1:54321', 'synthetic', {
    auth: {persistSession: false}, global: {fetch: async input => {
      const url = new URL(String(input)); urls.push(url);
      if (mode === 'http') return new Response('{}', {status: 400});
      const body = mode === 'malformed' ? [{}] : url.pathname.endsWith('wiper_sets')
        ? [{id: 'valid', driver_length_in: 26, passenger_length_in: 14}, {id: 'invalid', driver_length_in: 99, passenger_length_in: 14}]
        : [{sku: 'NOF1001'}, {sku: 'NBP1001'}];
      return Response.json(body);
    }},
  });
  const load = makeHighlightIndex(() => db);
  const result = await load();
  assert.deepEqual(result.wipers, [{id: 'valid', sku: 'WPFP1426'}]);
  assert(urls.every(url => url.searchParams.get('select')?.includes('price') === false));
  assert.equal(urls[0]?.searchParams.get('active'), 'eq.true');
  assert.equal(urls[1]?.searchParams.get('products.visibility_status'), 'eq.public');
  mode = 'http'; await assert.rejects(load, /Highlight index unavailable/);
  mode = 'malformed'; await assert.rejects(load);
});

test('catalogue edits invalidate public selections before audit; fulfilment and failed writes do not', async () => {
  const calls: string[] = [];
  const write = makeAdminWrite({authorize: async () => ({ok: true, value: {authUserId: 'admin', email: 'admin@example.invalid', role: 'admin'}}),
    repository: {write: async () => {calls.push('write'); return {};}},
    catalogue: {invalidate: () => {calls.push('invalidate');}},
    audit: {write: async () => {calls.push('audit'); throw Error('audit unavailable');}},
  });
  const id = '11111111-1111-4111-8111-111111111111';
  assert.equal((await write({kind: 'variant', id, active: true, price: 12})).ok, false);
  assert.deepEqual(calls, ['write', 'invalidate', 'audit']);
  calls.length = 0;
  await write({kind: 'fulfilment', id, status: 'packed', adminNote: null});
  assert.deepEqual(calls, ['write', 'audit']);
  calls.length = 0;
  await write({kind: 'variant', id, active: true, price: -1});
  assert.deepEqual(calls, []);
});
