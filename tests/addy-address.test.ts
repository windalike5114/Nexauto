import assert from 'node:assert/strict';
import test from 'node:test';
import {makeAddyRepository} from '../src/infrastructure/address-search';
import {makeSearchAddresses, makeResolveAddress} from '../src/application/address-search';
import {makeAddressSearchHandler, makeAddressDetailsHandler} from '../src/interface/address-search';
import {CheckoutShippingAddressSchema} from '../src/interface/commerce-validation';

const raw = {id: 8415250, dpid: 1284329, linzid: 1219612, number: '3', alpha: '', street: 'Osterley Way',
  unittype: '', unitnumber: '', floor: '', building: 'Genesis Building', rdnumber: '',
  suburb: 'Manukau', city: 'Auckland', mailtown: 'Auckland', region: 'Auckland', postcode: '2104',
  full: '3 Osterley Way, Manukau, Auckland 2104', paf: true, type: 'Urban', deleted: false};
const repository = (value: unknown) => makeAddyRepository('synthetic-key', 'synthetic-secret', async () => Response.json(value));

test('Addy search returns explicit candidates without requesting paid details for each suggestion', async () => {
  const calls: string[] = [];
  const repo = makeAddyRepository('synthetic-key', 'synthetic-secret', async (url, init) => {
    calls.push(String(url));
    assert.equal(new Headers(init?.headers).get('addy-api-key'), 'synthetic-key');
    assert.equal(new URL(String(url)).searchParams.get('secret'), 'synthetic-secret');
    assert.equal(init?.cache, 'no-store');
    return Response.json({addresses: [{id: 6088600, a: '3 Osterley Way, Manukau City Centre, Auckland 2104'},
      {id: 8415250, a: raw.full}]});
  });
  const result = await repo.search('3 Osterley Way');
  assert.deepEqual(result.map(row => row.placeId), ['addy:6088600', 'addy:8415250']);
  assert.equal(calls.length, 1);
  const url = new URL(calls[0] ?? '');
  assert.equal(url.origin, 'https://api-nz.addysolutions.com');
  assert.equal(url.searchParams.get('expostbox'), 'true');
  assert.equal(url.searchParams.has('exrural'), false);
  assert.equal(url.searchParams.has('exundeliver'), false);
  assert.equal(url.searchParams.has('key'), false);
});

test('selected Addy PAF record retains the Zappy-compatible Manukau and Genesis Building fields', async () => {
  const address = await repository(raw).resolve('addy:8415250');
  assert.equal(address?.line1, '3 Osterley Way');
  assert.equal(address?.line2, 'Genesis Building');
  assert.equal(address?.suburb, 'Manukau');
  assert.equal(address?.addy.building, 'Genesis Building');
  assert.equal(address?.addy.dpid, '1284329');
  assert.equal(address?.postcode, '2104');
});

test('physical and postal candidates remain distinct and missing Suburb is not invented from City', async () => {
  const physical = await repository({...raw, id: 6088600, suburb: 'Manukau City Centre', building: '', paf: false, type: 'NonPostal'})
    .resolve('addy:6088600');
  assert.equal(physical?.suburb, 'Manukau City Centre'); assert.equal(physical?.addy.isPostal, false);
  const bank = await repository({...raw, id: 5590748, number: '101', street: 'Bank Street', suburb: '',
    city: 'Te Awamutu', mailtown: '', postcode: '3800', dpid: null, paf: false})
    .resolve('addy:5590748');
  assert.equal(bank?.suburb, ''); assert.equal(bank?.city, 'Te Awamutu'); assert.equal(bank?.postcode, '3800');
});

test('Addy keeps unit, floor, building and rural delivery separately and avoids doubling house suffixes', async () => {
  const result = await repository({...raw, number: '80A', alpha: 'A', street: 'Queen Street', unittype: 'Flat',
    unitnumber: '2', floor: 'Floor 2', rdnumber: '33', mailtown: 'Postal City', city: 'Administrative City'})
    .resolve('addy:8415250');
  assert.equal(result?.line1, '80A Queen Street');
  assert.equal(result?.line2, 'Flat 2, Floor 2, Genesis Building, RD 33');
  assert.equal(result?.city, 'Postal City');
  assert.equal(result?.addy.floor, 'Floor 2'); assert.equal(result?.addy.unit, 'Flat 2');
  const suffix = await repository({...raw, number: 80, alpha: 'B'}).resolve('addy:8415250');
  assert.equal(suffix?.line1, '80B Osterley Way');
});

test('invalid IDs never form outbound paths and stale, deleted or incomplete provider records are rejected', async () => {
  let calls = 0;
  const repo = makeAddyRepository('fixture', 'fixture-secret', async () => {calls++; return Response.json(raw);});
  for (const id of ['../token', 'addy:0', 'geoapify:1', 'addy:1/other', 'addy:9999999999999999']) {
    assert.equal(await repo.resolve(id), null);
  }
  assert.equal(calls, 0);
  assert.equal(await repo.resolve('addy:1'), null);
  for (const change of [{deleted: true}, {street: ''}, {number: ''}, {type: 'PostBox'}, {city: '', mailtown: ''}]) {
    assert.equal(await repository({...raw, ...change}).resolve('addy:8415250'), null);
  }
  await assert.rejects(repository({...raw, postcode: 'wrong'}).resolve('addy:8415250'));
});

test('search and resolution use cases surface unavailable services without exposing credentials or upstream errors', async () => {
  const repo = makeAddyRepository('never-log-this-key', 'never-log-this-secret', async () => new Response('private diagnostic', {status: 401}));
  assert.deepEqual(await makeSearchAddresses(repo)('Some street'), {ok: false, error: {code: 'ADDRESS_SEARCH_UNAVAILABLE'}});
  assert.deepEqual(await makeResolveAddress(repo)('addy:1'), {ok: false, error: {code: 'ADDRESS_SEARCH_UNAVAILABLE'}});
  assert.deepEqual(await makeResolveAddress(null)('addy:1'), {ok: false, error: {code: 'ADDRESS_SEARCH_UNAVAILABLE'}});
  assert.deepEqual(await makeResolveAddress(repo)('bad'), {ok: false, error: {code: 'ADDRESS_NOT_FOUND'}});
  assert.deepEqual(await makeResolveAddress(repository(raw))('addy:1'), {ok: false, error: {code: 'ADDRESS_NOT_FOUND'}});
  assert.deepEqual(await makeSearchAddresses(null)('Street'), {ok: true, value: []});
  assert.deepEqual(await makeSearchAddresses(repo)(' x '), {ok: true, value: []});
  const resolved = await makeResolveAddress(repository(raw))('addy:8415250'); assert.equal(resolved.ok, true);
});

test('address HTTP boundaries validate duplicate and oversized parameters and report errors without pretending no matches', async () => {
  const search = makeAddressSearchHandler(makeSearchAddresses(repository({addresses: []})), true);
  for (const query of ['q=one&q=two', `q=${'x'.repeat(121)}`]) {
    assert.equal((await search(new Request(`https://shop.test/api/address/autocomplete?${query}`))).status, 400);
  }
  assert.equal((await search(new Request('https://shop.test/api/address/autocomplete?q=Queen'))).status, 200);
  const unavailable = makeAddressSearchHandler(makeSearchAddresses(null), false);
  assert.equal((await unavailable(new Request('https://shop.test/api/address/autocomplete?q=Queen'))).status, 503);
  const details = makeAddressDetailsHandler(makeResolveAddress(repository(raw)));
  for (const query of ['id=bad', 'id=addy:1&id=addy:2']) {
    assert.equal((await details(new Request(`https://shop.test/api/address/details?${query}`))).status, 400);
  }
  assert.equal((await details(new Request('https://shop.test/api/address/details?id=addy:1'))).status, 404);
  const success = await details(new Request('https://shop.test/api/address/details?id=addy:8415250'));
  assert.equal(success.status, 200); assert.match(success.headers.get('cache-control') ?? '', /no-store/);
  const failure = makeAddressDetailsHandler(makeResolveAddress(null));
  assert.equal((await failure(new Request('https://shop.test/api/address/details?id=addy:1'))).status, 503);
});

test('checkout validation preserves structured Addy provenance for server revalidation instead of trusting a browser verified flag', async () => {
  const resolved = await repository({...raw, floor: 'Floor 2'}).resolve('addy:8415250');
  assert(resolved);
  const input = {recipientName: 'Synthetic Buyer', phone: '0210000000', country: 'NZ', source: 'addy', ...resolved};
  const parsed = CheckoutShippingAddressSchema.parse(input);
  assert.equal(parsed.addy?.floor, 'Floor 2'); assert.equal(parsed.line2, 'Floor 2, Genesis Building');
  assert.equal(CheckoutShippingAddressSchema.safeParse({...input, verified: true}).success, false);
});
