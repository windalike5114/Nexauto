import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogueFilterKey, catalogueHasDeal, type CatalogueEntry } from '../src/domain/catalogue';
import { selectCataloguePage } from '../src/application/catalogue';
import { catalogueNavigationHref, cataloguePaginationHref, catalogueRequestFromLocation, parseCatalogueRequest } from '../src/interface/catalogue';

const product = (sku: string, changes: Partial<CatalogueEntry> = {}): CatalogueEntry => ({
  id: sku, sku, name: 'Replacement part', category: 'brakes', price: 100,
  image: '/part.png', href: '/brake-pads/' + sku, purchasable: true, attributes: {}, ...changes,
});
const entries = [
  product('OTHER', {status: 'not-listed', compareAtPrice: 120}),
  product('MAYBE', {status: 'conditional', category: 'filters'}),
  product('MATCH', {status: 'fits'}),
  product('DEAL', {status: 'fits', category: 'wipers', price: 53.4, compareAtPrice: 89}),
];

test('vehicle shopping keeps exact-fit and deal filters off and ranks fits before possible fits and other parts', () => {
  const request = catalogueRequestFromLocation({});
  assert.equal(request.category, 'all');
  assert.equal(request.fit, false);
  assert.equal(request.dealsOnly, false);
  const result = selectCataloguePage(entries, request, true);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.value.entries.map(entry => entry.sku), ['DEAL', 'MATCH', 'MAYBE', 'OTHER']);
  assert.equal(result.value.total, 4);
});

test('exact fits, deals and categories can be independently combined without hiding normal-price fits by default', () => {
  const exact = selectCataloguePage(entries, parseCatalogueRequest({fit: true}), true);
  const deals = selectCataloguePage(entries, parseCatalogueRequest({dealsOnly: true}), true);
  const combined = selectCataloguePage(entries, parseCatalogueRequest({fit: true, dealsOnly: true, category: 'wipers'}), true);
  if (!exact.ok || !deals.ok || !combined.ok) return assert.fail('Selection failed');
  assert.deepEqual(exact.value.entries.map(entry => entry.sku), ['DEAL', 'MATCH']);
  assert.deepEqual(deals.value.entries.map(entry => entry.sku), ['DEAL', 'OTHER']);
  assert.deepEqual(combined.value.entries.map(entry => entry.sku), ['DEAL']);
  assert.equal(deals.value.counts.all, 2);
  assert.equal(deals.value.counts.brakes, 1);
});

test('deal eligibility uses the actual rounded displayed reference price, with invalid references rejected', () => {
  assert.equal(catalogueHasDeal({price: 53.4, compareAtPrice: 89}), true);
  for (const reference of [undefined, null, 0, 99, 100, 100.001, Infinity, NaN]) {
    assert.equal(catalogueHasDeal({price: 100, compareAtPrice: reference}), false);
  }
  assert.equal(catalogueHasDeal({price: NaN, compareAtPrice: 120}), false);
});

test('deal state is validated and is part of catalogue cache identity', () => {
  const normal = parseCatalogueRequest({}), deals = parseCatalogueRequest({dealsOnly: true});
  assert.notEqual(catalogueFilterKey(normal, null), catalogueFilterKey(deals, null));
  assert.equal(catalogueRequestFromLocation({deals: '1', fit: 'vehicle'}).dealsOnly, true);
  assert.equal(catalogueRequestFromLocation({deals: 'true'}).dealsOnly, false);
  assert.throws(() => parseCatalogueRequest({dealsOnly: 'true'}));
});

test('landing filters and pagination keep their page, attribution and independent filters across navigation', () => {
  const search = 'category=wipers&deals=1&fit=vehicle&utm_source=christmas&page=2';
  for (const pathname of ['/', '/specials', '/shop']) {
    const href = catalogueNavigationHref(search, true, {category: 'filters'}, pathname);
    const url = new URL(href, 'https://shop.test');
    assert.equal(url.pathname, pathname);
    assert.equal(url.searchParams.get('deals'), '1');
    assert.equal(url.searchParams.get('fit'), 'vehicle');
    assert.equal(url.searchParams.get('utm_source'), 'christmas');
    assert.equal(url.searchParams.has('page'), false);
    assert.equal(new URL(cataloguePaginationHref(url.search, 3, pathname), url).searchParams.get('page'), '3');
    const reset = new URL(catalogueNavigationHref(url.search, true, {deals: null, fit: null}, pathname), url);
    assert.equal(reset.searchParams.has('deals'), false);
    assert.equal(reset.searchParams.has('fit'), false);
    assert.equal(reset.searchParams.get('category'), 'filters');
  }
});
