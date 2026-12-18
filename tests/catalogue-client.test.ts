import test from 'node:test';
import { mockRegularTradingDate } from './helpers/regular-trading-date';

import assert from 'node:assert/strict';
import { buildCataloguePage, catalogueHistoryState, catalogueNavigationHref, catalogueProductHref,
  parseCatalogueRequest, readCataloguePagination, requestCataloguePage,cataloguePageResponse } from '../src/interface/catalogue';
import type { VehicleContext } from '../src/domain/vehicle';

const vehicle: VehicleContext = { makeId: 'make', modelId: 'model', year: '2017', make: 'Toyota', model: 'Corolla', applicationId: 'a' };
const signal = () => new AbortController().signal;

mockRegularTradingDate();

test('zero stock remains visible with confirmed fitment and crosses the public boundary without quantities',()=>{
  const entry={id:'pair-1',sku:'WPFP1226',name:'Front pair',category:'wipers',price:79.99,image:'/pair.png',href:'/wipers/WPFP1226',
    purchasable:false,inventoryQuantity:0,attributes:{},status:'fits'} satisfies Parameters<typeof buildCataloguePage>[0][number];
  const page=buildCataloguePage([entry,{...entry,id:'preview',sku:'PREVIEW',inventoryQuantity:undefined}],parseCatalogueRequest({fit:true}),vehicle);
  assert.equal(page.total,1);
  assert.equal(page.items[0]?.outOfStock,true);
  assert.equal(page.items[0]?.purchasable,false);
  assert.equal(page.items[0]?.price,79.99);
  assert.equal('inventoryQuantity' in (page.items[0]??{}),false);
  assert.equal(cataloguePageResponse.safeParse(page).success,true);
  assert.equal(cataloguePageResponse.safeParse({...page,items:page.items.map(item=>({...item,purchasable:true}))}).success,false);
  assert.equal(cataloguePageResponse.safeParse({...page,items:page.items.map(item=>({...item,outOfStock:undefined}))}).success,false);
});

test('new catalogue client sends one bounded page with credentials and the current vehicle identity', async () => {
  const request = parseCatalogueRequest({ category: 'brakes', page: 7, fit: true });
  const page = buildCataloguePage([], request, vehicle);
  let calls = 0;
  const result = await requestCataloguePage(request, vehicle, signal(), async (url, init) => {
    calls++;
    assert.equal(url, '/api/catalogue/page?makeId=make&modelId=model');
    assert.equal(init?.credentials, 'same-origin');
    assert.equal(init?.cache, 'no-store');
    assert.equal(init?.method, 'POST');
    assert.deepEqual(JSON.parse(String(init?.body)), request);
    return Response.json(page);
  });
  assert.equal(calls, 1);
  assert.deepEqual(result, { ok: true, value: page });
  assert.equal(result.ok && result.value.page, 1);
});

test('new catalogue client rejects stale vehicle/filter responses and invalid public payloads', async () => {
  const request = parseCatalogueRequest({ query: 'NBP1200' });
  const page = buildCataloguePage([], request, vehicle);
  for (const body of [{ ...page, selectionKey: 'another-vehicle' }, { ...page, filterKey: 'another-filter' }, { ...page, total: -1 }]) {
    const result = await requestCataloguePage(request, vehicle, signal(), async () => Response.json(body));
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error.message, /selection has changed/);
  }
});

test('new catalogue client preserves rate-limit retry delays, including non-JSON failures', async () => {
  const request = parseCatalogueRequest({});
  for (const [header, expected] of [['20', 20], ['invalid', 10], ['Infinity', 10], ['9000', 3600]]) {
    const result = await requestCataloguePage(request, null, signal(), async () => Response.json({ error: 'Please retry later.' }, { status: 429, headers: { 'Retry-After': header } }));
    assert.deepEqual(result, { ok: false, error: { message: 'Please retry later.', retryAfterSeconds: expected } });
  }
  const malformed = await requestCataloguePage(request, null, signal(), async () => new Response('Unavailable', { status: 503, headers: { 'Retry-After': '15' } }));
  assert.deepEqual(malformed, { ok: false, error: { message: 'Could not load products.', retryAfterSeconds: 15 } });
  const broken = await requestCataloguePage(request, null, signal(), async () => { throw Error('private network detail'); });
  assert.equal(broken.ok, false);
  assert.doesNotMatch(JSON.stringify(broken), /private network detail/);
});

test('new catalogue navigation preserves filters while resetting paging and can clear fit scope', () => {
  const href = catalogueNavigationHref('category=brakes&fit=vehicle&f.position=Front&page=9&q=old', true, { q: 'DB-1802', 'f.position': null });
  const params = new URL(href, 'https://shop.test').searchParams;
  assert.equal(params.get('q'), 'DB-1802');
  assert.equal(params.get('category'), 'brakes');
  assert.equal(params.get('fit'), 'vehicle');
  assert.equal(params.has('page'), false);
  assert.equal(params.has('f.position'), false);
  assert.equal(new URL(catalogueNavigationHref(params.toString(), true, { fit: null }), 'https://shop.test').searchParams.has('fit'), false);
});

test('new catalogue history restores only valid matching pagination and preserves Next state on paging', () => {
  const pagination = { key: 'filter', page: 4 };
  const previous = { __NA: true, _N: true, tree: ['router'], scroll: 12 };
  const paged = catalogueHistoryState(previous, pagination);
  assert.deepEqual(readCataloguePagination(paged, 'filter'), pagination);
  assert.equal(paged.__NA, true);
  assert.deepEqual(readCataloguePagination(paged, 'other-filter'), { key: 'other-filter', page: 1 });
  for (const page of [0, -1, 1.5, 10001, '4']) assert.equal(readCataloguePagination({ nexautoCataloguePage: { key: 'filter', page } }, 'filter').page, 1);
  const navigation = catalogueHistoryState(previous, pagination, true);
  assert.equal('__NA' in navigation, false);
  assert.equal('_N' in navigation, false);
  assert.deepEqual(navigation.tree, ['router']);
  assert.deepEqual(catalogueHistoryState(null, pagination), { nexautoCataloguePage: pagination });
});

test('new catalogue product links accept supported detail routes without type assertions', () => {
  for (const href of ['/brake-pads/NBP1200', '/wipers/WPFP1624?rear=16', '/oil-filters/NOF1700', '/bulbs/NBL0010', '/products/example']) assert.equal(catalogueProductHref(href), href);
  for (const href of ['javascript:alert(1)', '//external.test/part', 'https://external.test', '/admin/orders', '/products/../../admin']) assert.equal(catalogueProductHref(href), '/contact');
});
