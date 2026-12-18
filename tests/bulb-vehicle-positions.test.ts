import test from 'node:test';
import assert from 'node:assert/strict';
import { productFitmentPositions, type ProductFitment, type FriendlyApplication } from '../src/domain/fitment';
import { makeFitmentAccess } from '../src/application/fitment';
import { makeCatalogueMatcher } from '../src/interface/catalogue-match';
import { buildCataloguePage, parseCatalogueRequest, cataloguePageResponse, requestCataloguePage } from '../src/interface/catalogue';
import { bulbFitmentPositionLabels } from '../src/interface/fitment';
import { makeProductVehicleView } from '../src/interface/product-detail';
import { makeProductDetailReader, makeReadProductFitmentContext } from '../src/application/product-detail';
import { makeReadCatalogue } from '../src/application/catalogue';
import { catalogueVehicleKey, type CatalogueEntry } from '../src/domain/catalogue';

const product = {sku: 'NBL5010', variantId: 'variant', category: 'bulbs'};
const rows: ProductFitment[] = [
  {applicationId: 'car-a', variantId: 'variant', position: 'headlight_low'},
  {applicationId: 'car-a', variantId: 'variant', position: 'fog_front'},
  {applicationId: 'car-a', variantId: 'other', position: 'tail'},
  {applicationId: 'car-b', variantId: 'variant', position: 'headlight_high'},
];
const vehicle = {makeId: 'make', modelId: 'model', year: '2017', make: 'Toyota', model: 'Corolla', applicationId: 'car-a'};
const entry: CatalogueEntry = {id: 'variant', ...product, name: 'Bulb', price: 20, image: '/bulb.png', href: '/bulbs/NBL5010', purchasable: true, attributes: {}};
const application = (id: string): FriendlyApplication => ({id, seriesId: id, seriesName: 'A', powertrainId: id, engine: '1.5L', variantId: id, variantName: '', bodyStyle: 'Sedan', driveType: 'FWD', vehicleClass: 'Passenger'});

test('positions belong to the selected vehicle and variant, never the generic bulb', () => {
  assert.deepEqual(productFitmentPositions(['car-a'], product, rows), ['fog_front', 'headlight_low']);
  assert.deepEqual(productFitmentPositions(['car-b'], product, rows), ['headlight_high']);
  assert.deepEqual(productFitmentPositions(['missing'], product, rows), []);
  assert.deepEqual(productFitmentPositions([], product, rows), []);
  assert.deepEqual(productFitmentPositions(['car-a'], {...product, variantId: undefined}, rows), []);
  assert.deepEqual(productFitmentPositions(['car-a'], {...product, category: 'filters'}, rows), []);
  assert.deepEqual(productFitmentPositions(['car-a', 'car-b'], product, rows), []);
  assert.deepEqual(productFitmentPositions(['car-a', 'car-b'], product, [...rows, {applicationId: 'car-b', variantId: 'variant', position: ' fog_front '}]), ['fog_front']);
});

test('unknown and unspecified positions stay hidden; distinct confirmed positions are labelled once', () => {
  assert.deepEqual(bulbFitmentPositionLabels(['headlight_low', 'headlight_low', 'indicator_unspecified', 'unknown', 'indicator_rear']), ['Low beam', 'Rear indicator']);
  assert.deepEqual(bulbFitmentPositionLabels(), []);
  assert.deepEqual(bulbFitmentPositionLabels(['constructor', 'toString']), []);
});

test('fitment use case, matcher and public page keep the selected vehicle positions in sync', async () => {
  const access = makeFitmentAccess({products: async () => rows, wipers: async () => []});
  const matcher = makeCatalogueMatcher(async (ids, products) => {
    const result = await access(ids, products);
    assert.equal(result.ok, true);
    return result.ok ? result.value : [];
  });
  const [a] = await matcher([entry], vehicle, [application('car-a')]);
  const [b] = await matcher([entry], {...vehicle, applicationId: 'car-b'}, [application('car-b')]);
  assert.ok(a); assert.ok(b);
  const page = buildCataloguePage([a], parseCatalogueRequest({}), vehicle);
  assert.deepEqual(page.items[0]?.vehiclePositions, ['Front fog light', 'Low beam']);
  assert.equal(cataloguePageResponse.safeParse(page).success, true);
  assert.deepEqual(buildCataloguePage([b], parseCatalogueRequest({}), {...vehicle, applicationId: 'car-b'}).items[0]?.vehiclePositions, ['High beam']);
  assert.equal(buildCataloguePage([a], parseCatalogueRequest({}), null).items[0]?.vehiclePositions, undefined);
  assert.equal(buildCataloguePage([{...a, status: 'conditional'}], parseCatalogueRequest({}), vehicle).items[0]?.vehiclePositions, undefined);
  assert.equal(buildCataloguePage([{...a, category: 'brakes'}], parseCatalogueRequest({}), vehicle).items[0]?.vehiclePositions, undefined);
  assert.doesNotMatch(JSON.stringify(page), /fitmentPositions|matchedApplicationIds|variantId/);
  assert.deepEqual(entry.attributes, {});
  const invalid = {...page, items: page.items.map(item => ({...item, status: 'not-listed'}))};
  assert.equal(cataloguePageResponse.safeParse(invalid).success, false);
});

test('detail context only exposes confirmed vehicle-specific locations and errors clear prior positions', async () => {
  const context = await makeProductVehicleView(makeProductDetailReader({vehicle: async () => vehicle,
    compatibility: async () => ({status: 'fits', positions: ['tail', 'reverse']})}))('NBL5010');
  assert.deepEqual(context.vehiclePositions, ['Tail light', 'Reversing light']);
  assert.equal(context.vehicle, vehicle);
  const uncertain = await makeProductVehicleView(makeProductDetailReader({vehicle: async () => vehicle,
    compatibility: async () => ({status: 'conditional', positions: ['tail']})}))('NBL5010');
  assert.equal(uncertain.vehiclePositions, undefined);
  const read = await makeReadCatalogue({entries: async () => [{...entry, fitmentPositions: ['tail'], status: 'fits'}],
    vehicle: async () => vehicle, match: async () => {throw Error('private');}})();
  assert.equal(read.ok, true);
  if (read.ok) assert.equal(read.value.entries[0]?.fitmentPositions, undefined);
});

test('changing configuration groups or members rejects stale bulb locations even within the same model/year', async () => {
  const first = {...vehicle, applicationId: undefined, variantGroup: 'group-one', applicationIds: ['car-a', 'car-c']};
  const second = {...first, variantGroup: 'group-two', applicationIds: ['car-b']};
  const request = parseCatalogueRequest({});
  const stale = buildCataloguePage([{...entry, status: 'fits', fitmentPositions: ['headlight_low']}], request, first);
  assert.notEqual(catalogueVehicleKey(first), catalogueVehicleKey(second));
  assert.notEqual(catalogueVehicleKey(first), catalogueVehicleKey({...first, applicationIds: ['car-a']}));
  assert.equal(catalogueVehicleKey(first), catalogueVehicleKey({...first, applicationIds: ['car-c', 'car-a']}));
  const response = await requestCataloguePage(request, second, new AbortController().signal, async () => Response.json(stale));
  assert.equal(response.ok, false);
  if(!response.ok)assert.match(response.error.message, /selection has changed/);
});

test('bulb detail uses its trusted variant directly and shares the catalogue fitment decision', async () => {
  const fitment = makeFitmentAccess({products: async () => rows, wipers: async () => []});
  const read = makeReadProductFitmentContext({vehicle: async () => vehicle, applicationIds: async () => ['car-a'],
    fitment: async (ids, selected) => {
      assert.equal(selected.variantId, 'variant');
      const result = await fitment(ids, [selected]);
      assert.ok(result.ok && result.value[0]);
      return result.value[0];
    }});
  const context = await makeProductVehicleView(read)(product);
  assert.equal(context.vehicleFitmentStatus, 'fits');
  assert.deepEqual(context.vehiclePositions, ['Front fog light', 'Low beam']);
  const empty = makeReadProductFitmentContext({vehicle: async () => null,
    applicationIds: async () => {throw Error('must not resolve');}, fitment: async () => {throw Error('must not match');}});
  assert.deepEqual(await empty(product), {ok: true, value: {vehicle: null, compatibility: null}});
});

test('bulb detail retains the checked vehicle on lookup failure and never displays conditional positions', async () => {
  const ports = {vehicle: async () => vehicle, applicationIds: async () => ['car-a'],
    fitment: async () => ({status: 'conditional', conditions: ['Confirm configuration'], matchedApplicationIds: ['car-a'], matchedPositions: ['tail']} satisfies import('../src/domain/fitment').FitmentDecision)};
  const context = await makeProductVehicleView(makeReadProductFitmentContext(ports))(product);
  assert.equal(context.vehiclePositions, undefined);
  assert.equal(context.vehicleFitmentCondition, 'Confirm configuration');
  const failed = await makeReadProductFitmentContext({...ports, fitment: async () => {throw Error('private');}})(product);
  assert.deepEqual(failed, {ok: false, error: {code: 'PRODUCT_CONTEXT_UNAVAILABLE', vehicle}});
});
