import test from 'node:test';
import assert from 'node:assert/strict';
import { makeVehicleLookup } from '../src/application/vehicle';
import { makeConsumeQuota } from '../src/application/quota';
import { createCatalogHandler, createApplicationsHandler } from '../src/interface/vehicle';
import { exceedsApplicationLimit, groupCatalogModels, groupIdenticalOptions, engineLabelWithCodes, VehicleSelectionTooBroadError } from '../src/domain/vehicle';
import type { VehicleRepository } from '../src/domain/vehicle';
import { fixtureGuard, allowedQuota } from './helpers/quota-fixture';

const makeId = 'mk_1234567890abcdef1234', modelId = 'md_1234567890abcdef1234';
const application = { id: 'ap_1234567890abcdef1234', seriesId: null, seriesName: '', powertrainId: 'pt', engine: '1.5', variantId: 'va', variantName: 'Hatch', bodyStyle: 'Hatch', driveType: 'FWD', vehicleClass: 'Car' };
const repository = (changes: Partial<VehicleRepository> = {}): VehicleRepository => ({
  makes: async () => [{ id: makeId, name: 'Toyota' }],
  models: async () => [{ id: modelId, name: 'Corolla', aliases: ['Corolla'], modelIds: [modelId] }],
  years: async () => [2017], applications: async () => [application], ...changes,
});
const request = (query = '') => new Request(`https://shop.test/api/vehicles/catalog${query}`);
const applicationsQuery = `?makeId=${makeId}&modelId=${modelId}&year=2017`;

test('vehicle use cases select exactly one injected repository operation and preserve queries', async () => {
  const calls: unknown[] = [];
  const lookup = makeVehicleLookup(repository({
    models: async id => { calls.push(id); return []; },
    years: async (make, model) => { calls.push([make, model]); return [2017]; },
    applications: async query => { calls.push(query); return [application]; },
  }));
  assert.deepEqual(await lookup.catalog({}), { ok: true, value: { makes: [{ id: makeId, name: 'Toyota' }] } });
  assert.deepEqual(await lookup.catalog({ makeId }), { ok: true, value: { models: [] } });
  assert.deepEqual(await lookup.catalog({ makeId, modelId }), { ok: true, value: { years: [2017] } });
  assert.deepEqual(await lookup.applications({ makeId, modelId, year: 2017 }), { ok: true, value: { applications: [application] } });
  assert.deepEqual(calls, [makeId, [makeId, modelId], { makeId, modelId, year: 2017 }]);
});

test('vehicle use cases return safe failures and enforce the 500 configuration limit', async () => {
  const reject = async () => { throw new Error('secret SQL'); };
  const lookup = makeVehicleLookup(repository({ makes: reject, models: reject, years: reject, applications: reject }));
  for (const query of [{}, { makeId }, { makeId, modelId }]) assert.deepEqual(await lookup.catalog(query), { ok: false, error: 'LOOKUP_UNAVAILABLE' });
  assert.deepEqual(await lookup.applications({ makeId, modelId, year: 2017 }), { ok: false, error: 'LOOKUP_UNAVAILABLE' });
  const atLimit = makeVehicleLookup(repository({ applications: async () => Array.from({ length: 500 }, () => application) }));
  assert.equal((await atLimit.applications({ makeId, modelId, year: 2017 })).ok, true);
  const overLimit = makeVehicleLookup(repository({ applications: async () => Array.from({ length: 501 }, () => application) }));
  assert.deepEqual(await overLimit.applications({ makeId, modelId, year: 2017 }), { ok: false, error: 'SELECTION_TOO_BROAD' });
  const boundedAdapter = makeVehicleLookup(repository({ applications: async () => { throw new VehicleSelectionTooBroadError(); } }));
  assert.deepEqual(await boundedAdapter.applications({ makeId, modelId, year: 2017 }), { ok: false, error: 'SELECTION_TOO_BROAD' });
});

test('HTTP adapter validates duplicates, unknown fields, relation scope and canonical years before lookup', async () => {
  let calls = 0;
  const lookup = makeVehicleLookup(repository({ makes: async () => { calls++; return []; } }));
  const catalog = createCatalogHandler(lookup, fixtureGuard());
  const applications = createApplicationsHandler(lookup, fixtureGuard(), () => 2026);
  for (const query of ['?all=1', '?catalog=all', `?makeId=${makeId}&makeId=${makeId}`, `?modelId=${modelId}`, '?makeId=bad']) assert.equal((await catalog(request(query))).status, 400);
  for (const year of ['2017.0', '2e3', '1885', '2029', '2017&year=2017']) assert.equal((await applications(request(`?makeId=${makeId}&modelId=${modelId}&year=${year}`))).status, 400);
  assert.equal(calls, 0);
  assert.equal((await applications(request(applicationsQuery))).status, 200);
});

test('HTTP adapter strips private output fields and maps invalid provider output to a safe 500', async () => {
  const lookup = makeVehicleLookup(repository({ makes: async () => [{ id: makeId, name: 'Toyota', secret: 'hidden' }] }));
  assert.deepEqual(await (await createCatalogHandler(lookup, fixtureGuard())(request())).json(), { ok:true,data:{ makes: [{ id: makeId, name: 'Toyota' }] } });
  const invalid = makeVehicleLookup(repository({ years: async () => [NaN] }));
  const result = await createCatalogHandler(invalid, fixtureGuard())(request(`?makeId=${makeId}&modelId=${modelId}`));
  assert.equal(result.status, 500);
  assert.deepEqual(await result.json(), { ok:false,error:{code:'LOOKUP_UNAVAILABLE',message:'Could not load vehicle catalogue.'} });
});

test('guard rejects before cached repository reads and response headers survive all outcomes', async () => {
  let reads = 0, consumes = 0;
  const lookup = makeVehicleLookup(repository({ makes: async () => { reads++; return []; } }));
  const handler = createCatalogHandler(lookup, fixtureGuard({ consume: async () => ({ ...allowedQuota, allowed: ++consumes === 1, reason: 'request_rate' }) }));
  for (const status of [200, 429, 429]) {
    const response = await handler(request());
    assert.equal(response.status, status);
    assert.match(response.headers.get('cache-control') ?? '', /private, no-store/);
  }
  assert.equal(reads, 1); assert.equal(consumes, 3);
});

test('quota use case preserves input and decision and handles shared storage failure', async () => {
  const input = { networkHash: 'n', sessionHash: 's', vehicleHash: null, requestClass: 'api' as const };
  assert.deepEqual(await makeConsumeQuota({ consume: async actual => { assert.deepEqual(actual, input); return allowedQuota; } })(input), { ok: true, value: allowedQuota });
  assert.deepEqual(await makeConsumeQuota({ consume: async () => { throw new Error('secret'); } })(input), { ok: false, error: 'SHARED_STORAGE_UNAVAILABLE' });
});

test('domain boundaries preserve empty and alias families without inventing identities', () => {
  assert.equal(exceedsApplicationLimit([]), false);
  assert.equal(exceedsApplicationLimit(Array(501)), true);
  assert.deepEqual(groupCatalogModels('Unknown', []), []);
  assert.deepEqual(groupCatalogModels('Toyota', [{ id: 'a', name: 'Vitz', years: [2017] }, { id: 'b', name: 'Yaris', years: [2018] }]), [{ id: 'a', name: 'Vitz / Yaris', years: [2018, 2017], modelIds: ['a', 'b'], aliases: ['Vitz', 'Yaris'] }]);
  assert.equal(groupCatalogModels('Unknown', [{ id: 'a', name: 'A-B', years: [] }, { id: 'b', name: 'AB', years: [] }]).length, 1);
  assert.equal(groupIdenticalOptions([{ id: 'a', name: 'A B' }, { id: 'b', name: 'AB' }, { id: 'a', name: 'AB' }])[0]?.ids.length, 2);
  assert.equal(engineLabelWithCodes('Petrol', ''), 'Petrol');
  assert.match(engineLabelWithCodes('1.5L Petrol', '1.5L 1NZ-FE PETROL'), /1NZ-FE/);
});
