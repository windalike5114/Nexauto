import test from 'node:test';
import assert from 'node:assert/strict';
import { sortCatalogue, type CatalogueEntry } from '../src/domain/catalogue';
import { makeReadRankedCatalogue } from '../src/application/catalogue';
import { buildCataloguePage, parseCatalogueRequest, cataloguePageResponse } from '../src/interface/catalogue';

const entry = (sku: string, changes: Partial<CatalogueEntry> = {}): CatalogueEntry => ({
  id: sku, sku, name: sku, category: 'bulbs', price: 20, image: '/item.png', href: `/bulbs/${sku}`,
  purchasable: true, attributes: {}, ...changes,
});
const demand = (sku: string, paidQuantity = 0, visitors = 0) => ({ sku, paidQuantity, visitors });
const skus = (rows: CatalogueEntry[], selected = false, sort = 'featured') => sortCatalogue(rows, sort, selected).map(row => row.sku);

test('default ranking keeps category order and single front/rear blades after complete wiper pairs', () => {
  const rows = [entry('lamp', {price: 500}), entry('filter', {category: 'filters', price: 10}),
    entry('brake', {category: 'brakes', price: 5}), entry('rear', {category: 'wipers', attributes: {rear_length: ['12″']}, price: 60}),
    entry('single', {category: 'wipers', attributes: {front_blade_count: ['1']}, price: 100}),
    entry('pair', {category: 'wipers', price: 50})];
  assert.deepEqual(skus(rows), ['pair', 'single', 'rear', 'brake', 'filter', 'lamp']);
  assert.deepEqual(skus([...rows].reverse()), skus(rows));
  assert.equal(rows[0]?.sku, 'lamp');
});

test('vehicle fit precedes category, singles, price and popularity, including exact unconfirmed bulbs', () => {
  const rows = [entry('pair', {category: 'wipers', status: 'not-listed', price: 500}),
    entry('single', {category: 'wipers', status: 'fits', attributes: {front_blade_count: ['1']}}),
    entry('bulb', {status: 'fits', price: 1}), entry('possible', {status: 'conditional'}),
    entry('unavailable', {status: 'unavailable', popularity: demand('unavailable', 1000)})];
  assert.deepEqual(skus(rows, true), ['single', 'bulb', 'possible', 'unavailable', 'pair']);
  assert.equal(skus([entry('exact', {searchRank: 0}), entry('fits', {status: 'fits', searchRank: 1})], true)[0], 'fits');
});

test('unconfirmed bulbs follow matched products across every sort, search rank and pagination boundary',()=>{
  const unknown=entry('exact-bulb',{status:'not-listed',searchRank:0,price:1000,popularity:demand('exact-bulb',999)});
  const rows=[unknown,entry('fits-filter',{category:'filters',status:'fits',searchRank:4,price:1}),
    entry('possible-brake',{category:'brakes',status:'conditional',searchRank:4,price:2}),
    entry('unavailable-bulb',{status:'unavailable',searchRank:0,price:2000})];
  for(const sort of ['featured','price-asc','price-desc','name-asc']){
    const ordered=skus(rows,true,sort);
    assert(ordered.indexOf('exact-bulb')>ordered.indexOf('fits-filter'),sort);
    assert(ordered.indexOf('exact-bulb')>ordered.indexOf('possible-brake'),sort);
    assert(ordered.indexOf('unavailable-bulb')>ordered.indexOf('fits-filter'),sort);
    assert(['exact-bulb','unavailable-bulb'].includes(skus(rows,false,sort)[0]),sort);
  }
  assert.equal(skus([unknown,entry('other-unknown',{searchRank:4})],true)[0],'exact-bulb');
  const matched=Array.from({length:24},(_,index)=>entry(`fit-${index}`,{status:'fits',searchRank:4}));
  const vehicle={makeId:'make',modelId:'model',make:'Make',model:'Model',year:'2017',applicationId:'app'};
  const first=buildCataloguePage([unknown,...matched],parseCatalogueRequest({}),vehicle);
  const second=buildCataloguePage([unknown,...matched],parseCatalogueRequest({page:2}),vehicle);
  assert(first.items.every(item=>item.status==='fits'));
  assert.equal(second.items[0]?.sku,'exact-bulb');
});

test('selected vehicle keeps matching products first and promotes bulbs within the unconfirmed remainder',()=>{
  const rows=[entry('unknown-wiper',{category:'wipers',status:'not-listed',price:999,searchRank:0}),
    entry('unknown-filter',{category:'filters',status:'not-listed',price:500,searchRank:0}),
    entry('unknown-bulb',{status:'not-listed',price:1,searchRank:4}),
    entry('unavailable-bulb',{status:'unavailable',price:2,searchRank:4}),
    entry('fits-filter',{category:'filters',status:'fits',price:3,searchRank:4}),
    entry('possible-wiper',{category:'wipers',status:'conditional',price:4,searchRank:4})];
  for(const sort of ['featured','price-asc','price-desc','name-asc']){
    const ordered=skus(rows,true,sort);
    for(const matched of ['fits-filter','possible-wiper'])for(const unknown of ['unknown-wiper','unknown-filter','unknown-bulb','unavailable-bulb'])
      assert(ordered.indexOf(matched)<ordered.indexOf(unknown),sort);
    for(const bulb of ['unknown-bulb','unavailable-bulb'])for(const other of ['unknown-wiper','unknown-filter'])
      assert(ordered.indexOf(bulb)<ordered.indexOf(other),sort);
    const unconfirmedOnly=skus(rows.slice(0,4),true,sort);
    assert(unconfirmedOnly.indexOf('unknown-bulb')<unconfirmedOnly.indexOf('unknown-wiper'),sort);
  }
});

test('pack price descends until established paid sales or unique visitors justify promotion', () => {
  const rows = [entry('expensive', {price: 100}), entry('cheap', {price: 2}),
    entry('tiny-sample', {price: 3, popularity: demand('tiny-sample', 2, 19)}),
    entry('viewed', {price: 5, popularity: demand('viewed', 0, 20)}),
    entry('seller', {price: 6, popularity: demand('seller', 3)}),
    entry('best-seller', {price: 1, popularity: demand('best-seller', 4)})];
  assert.deepEqual(skus(rows), ['best-seller', 'seller', 'viewed', 'expensive', 'tiny-sample', 'cheap']);
  assert.deepEqual(skus([entry('views-b', {popularity: demand('views-b', 3, 21)}), entry('views-a', {popularity: demand('views-a', 3, 22)})]), ['views-a', 'views-b']);
  assert.deepEqual(skus([entry('a', {purchasable: false, price: 500}), entry('b')]), ['b', 'a']);
});

test('possible fits follow confirmed fits within their category across every default catalogue scope', () => {
  const rows = [entry('possible-filter', {category:'filters',status:'conditional',price:1000,popularity:demand('possible-filter',99)}),
    entry('fits-bulb', {status:'fits'}), entry('unknown-wiper', {category:'wipers',status:'not-listed'}),
    entry('fits-filter', {category:'filters',status:'fits',price:1}),
    entry('possible-brake', {category:'brakes',status:'conditional'}),
    entry('fits-single', {category:'wipers',status:'fits',attributes:{front_blade_count:['1']}}),
    entry('possible-pair', {category:'wipers',status:'conditional'})];
  const expected = ['fits-single','possible-pair','possible-brake','fits-filter','possible-filter','fits-bulb','unknown-wiper'];
  assert.deepEqual(skus(rows,true),expected);
  assert.deepEqual(skus([...rows].reverse(),true),expected);
  assert.deepEqual(skus(rows.filter(row=>row.category==='filters'),true),['fits-filter','possible-filter']);
  assert.deepEqual(skus(rows,false),['possible-pair','unknown-wiper','fits-single','possible-brake','possible-filter','fits-filter','fits-bulb']);
  const context = {makeId:'make',modelId:'model',make:'Make',model:'Model',year:'2015',applicationId:'application'};
  const page = buildCataloguePage(rows,parseCatalogueRequest({}),context);
  assert.deepEqual(page.items.map(row=>row.sku),expected);
  assert.deepEqual(skus(rows,true,'price-desc').slice(0,3),['fits-bulb','fits-single','fits-filter']);
});

test('explicit price and name orders bypass featured merchandising rules', () => {
  const rows = [entry('A', {price: 1, popularity: demand('A', 100)}), entry('Z', {category: 'wipers', price: 100})];
  assert.deepEqual(skus(rows, false, 'price-asc'), ['A', 'Z']);
  assert.deepEqual(skus(rows, false, 'price-desc'), ['Z', 'A']);
  assert.deepEqual(skus(rows, false, 'name-asc'), ['A', 'Z']);
});

test('featured sorting covers the full result set before pagination and keeps popularity private', () => {
  const rows = Array.from({length: 30}, (_, i) => entry(`NBL${i}`, {price: i + 1, popularity: demand(`NBL${i}`)}));
  const first = buildCataloguePage(rows, parseCatalogueRequest({}), null);
  const second = buildCataloguePage(rows, parseCatalogueRequest({page: 2}), null);
  assert.equal(first.items[0]?.sku, 'NBL29');
  assert.equal(second.items[0]?.sku, 'NBL5');
  assert.equal(new Set([...first.items, ...second.items].map(row => row.sku)).size, 30);
  assert.doesNotMatch(JSON.stringify(first), /popularity|paidQuantity|visitors/);
  assert.equal(cataloguePageResponse.safeParse(first).success, true);
});

test('ranking use case attaches aggregate demand, preserves inputs, and tolerates analytics failure', async () => {
  const rows = [entry('A'), entry('B')];
  const read = makeReadRankedCatalogue({entries: async () => rows, popularity: async () => [demand('A', 4)]});
  const result = await read();
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.value[0]?.popularity?.paidQuantity, 4);
  assert.equal(rows[0]?.popularity, undefined);
  const fallback = await makeReadRankedCatalogue({entries: async () => rows, popularity: async () => {throw Error('private');}})();
  assert.equal(fallback.ok, true);
  if (fallback.ok) assert.deepEqual(skus(fallback.value), ['A', 'B']);
  assert.deepEqual(await makeReadRankedCatalogue({entries: async () => {throw Error('private');}, popularity: async () => []})(),
    {ok: false, error: {code: 'CATALOGUE_UNAVAILABLE'}});
});
