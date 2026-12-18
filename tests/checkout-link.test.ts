import test from 'node:test';
import assert from 'node:assert/strict';
import { makePrepareCheckoutLink } from '../src/application/checkout-link';
import { checkoutLinkVehicle, checkoutLinkProductAvailable, checkoutLinkNeedsConfirmation, type CheckoutLinkRequest } from '../src/domain/checkout-link';
import { parseCheckoutLink, checkoutLinkPath, checkoutLinkErrorMessage } from '../src/interface/checkout-link';
import type { VehicleApplication, VehicleModel, VehicleOption } from '../src/domain/vehicle';
import type { WiperSet } from '../src/domain/storefront';
import type { WiperEvidence } from '../src/domain/fitment';
import { appRoute, buildBreadcrumbTrail } from '../src/interface/navigation';

const firstId = 'ap_a0f79cfa0b9c3cdc89b4', secondId = 'ap_ccb02df3c8cc8894d860';
const request: CheckoutLinkRequest = { sku: 'WPFP1626', qty: 1, makeId: 'mk_9d7bed9cba7f301b49df',
  modelId: 'md_f43453693bde07c2bfa7', year: 2020, applicationIds: [firstId, secondId] };
const makes: VehicleOption[] = [{ id: request.makeId, name: 'HYUNDAI' }];
const models: VehicleModel[] = [{ id: request.modelId, name: 'TUCSON', aliases: [], modelIds: [request.modelId] }];
const applications: VehicleApplication[] = [firstId, secondId].map((id, index) => ({ id, seriesId: 'series-' + index,
  seriesName: index ? 'TL' : 'TLE', powertrainId: 'engine', engine: '1.6L Turbo Petrol 4-cyl — G4FJ',
  displayEngine: '1.6L Turbo Petrol', variantId: 'variant', variantName: 'SUV AWD', bodyStyle: 'SUV', driveType: 'AWD', vehicleClass: 'Passenger' }));
const product: WiperSet = { id: 'cb279011-c15c-4df5-9937-aa4b12823e98', sku: request.sku, slug: 'wiper-pair-26-16', name: 'Front pair',
  setType: 'front_pair', driverLengthIn: 26, passengerLengthIn: 16, rearLengthIn: null, price: 53.4, compareAtPrice: 89,
  active: true, commerceStatus: 'active', checkoutEnabled: true, purchasable: true, inventoryQuantity: 10 };
const evidence: WiperEvidence[] = request.applicationIds.map(applicationId => ({ applicationId, configurationId: 'configuration',
  driverLengthIn: 26, passengerLengthIn: 16, rearLengthIn: 14, frontConnector: '2', rearConnector: null }));

function fixture() {
  return { vehicles: { makes: async () => makes, models: async () => models, applications: async () => applications },
    wipers: { getWiperSetBySku: async (): Promise<WiperSet | null> => product }, fitments: { wipers: async () => evidence }, image: () => '/pair.png' };
}

test('checkout links use the checkout breadcrumb rather than a cancelled-payment state', () => {
  for (const hasVehicle of [false, true]) {
    assert.deepEqual(buildBreadcrumbTrail('/checkout/link', null, hasVehicle), buildBreadcrumbTrail('/checkout', null, hasVehicle));
  }
});

test('checkout link fixes exact membership and round-trips without trusting prices or customer details', () => {
  const location = checkoutLinkPath(request), query = Object.fromEntries(new URL(location, 'https://example.com').searchParams);
  assert.deepEqual(parseCheckoutLink(query), request);
  assert.equal(appRoute(location), location);
  assert.equal(parseCheckoutLink({ ...query, qty: undefined })?.qty, 1);
  for (const extra of [{ price: '0.01' }, { email: 'customer@example.com' }, { next: 'https://evil.example' }]) {
    assert.equal(parseCheckoutLink({ ...query, ...extra }), null);
  }
  for (const invalid of [{ qty: '0' }, { qty: '100' }, { qty: '1.5' }, { qty: ['1', '2'] }, { year: '2101' },
    { sku: 'NBL5317' }, { makeId: 'make' }, { modelId: 'model' }, { applications: '' },
    { applications: firstId + ',' + firstId }, { applications: 'ap_bad' }, { applications: [firstId, secondId] },
    { applications: 'a'.repeat(1201) }]) {
    assert.equal(parseCheckoutLink({ ...query, ...invalid }), null);
  }
});

test('checkout vehicle snapshots resolve current labels and never broaden the supplied application set', () => {
  const vehicle = checkoutLinkVehicle(request, makes, models, applications);
  assert.ok(vehicle); assert.equal(vehicle.engine, '1.6L Turbo Petrol 4-cyl — G4FJ');
  assert.deepEqual(vehicle.applicationIds, request.applicationIds); assert.equal(vehicle.applicationId, undefined);
  assert.equal(vehicle.variantGroup, '["suv","1.6l turbo petrol","awd","passenger",""]');
  const single = checkoutLinkVehicle({ ...request, applicationIds: [firstId] }, makes, models, applications);
  assert.equal(single?.applicationId, firstId); assert.equal(single?.variantGroup, undefined);
  assert.equal(single?.chassis, 'TLE'); assert.equal(single?.generationId, 'series-0');
  assert.equal(checkoutLinkVehicle(request, [], models, applications), null);
  assert.equal(checkoutLinkVehicle(request, makes, [], applications), null);
  assert.equal(checkoutLinkVehicle({ ...request, applicationIds: [] }, makes, models, applications), null);
  assert.equal(checkoutLinkVehicle(request, makes, models, applications.slice(0, 1)), null);
  assert.equal(checkoutLinkVehicle(request, makes, models, applications.map((row, index) => index ? { ...row, driveType: 'FWD' } : row)), null);
  const unspecified = checkoutLinkVehicle({ ...request, applicationIds: [firstId] }, makes, models,
    applications.map(row => ({ ...row, seriesId: null })));
  assert.equal(unspecified?.generationId, undefined);
});

test('checkout links require sellable products and enough inventory for the complete requested quantity', () => {
  assert.equal(checkoutLinkProductAvailable(product, 10), true);
  const unavailableProducts: Array<WiperSet | null> = [null, { ...product, purchasable: false }, { ...product, active: false },
    { ...product, checkoutEnabled: false }, { ...product, commerceStatus: 'enquiry' },
    { ...product, inventoryQuantity: undefined }, { ...product, inventoryQuantity: 0 }];
  for (const unavailable of unavailableProducts) {
    assert.equal(checkoutLinkProductAvailable(unavailable, 1), false);
  }
  for (const quantity of [0, -1, 1.5, NaN, Infinity, 11, 100]) assert.equal(checkoutLinkProductAvailable(product, quantity), false);
});

test('prepared links use authoritative product and vehicle data with front blades only', async () => {
  const deps = fixture();
  const run = makePrepareCheckoutLink(deps);
  const result = await run({ ...request, qty: 2 });
  assert.equal(result.ok, true); if (!result.ok) return;
  assert.equal(result.value.items.length, 1, 'the 14 inch rear blade must not be silently added');
  const line = result.value.items[0]; assert.ok(line);
  assert.equal(line.sku, product.sku); assert.equal(line.variantId, product.id); assert.equal(line.qty, 2); assert.equal(line.price, 53.4);
  assert.equal(line.attributes.vehicle_fitment_status, 'fits');
  assert.deepEqual(JSON.parse(String(line.attributes.vehicle_selection)).applicationIds, request.applicationIds);
  assert.equal(checkoutLinkNeedsConfirmation([], result.value), false);
  assert.equal(checkoutLinkNeedsConfirmation([line], result.value), false);
  assert.equal(checkoutLinkNeedsConfirmation([{ ...line, qty: 3 }], result.value), true);
  assert.equal(checkoutLinkNeedsConfirmation([{ ...line, sku: 'WPFP1826' }], result.value), true);
  assert.equal(checkoutLinkNeedsConfirmation([line, line], result.value), true);
});

test('checkout preparation rejects missing vehicles, unavailable inventory, partial matches, and competing configurations', async () => {
  const missingVehicle = fixture(); missingVehicle.vehicles.applications = async () => [];
  assert.deepEqual(await makePrepareCheckoutLink(missingVehicle)(request), { ok: false, error: { code: 'VEHICLE_UNAVAILABLE' } });
  const missingProduct = fixture(); missingProduct.wipers.getWiperSetBySku = async () => null;
  assert.deepEqual(await makePrepareCheckoutLink(missingProduct)(request), { ok: false, error: { code: 'PRODUCT_UNAVAILABLE' } });
  assert.deepEqual(await makePrepareCheckoutLink(fixture())({ ...request, qty: 11 }), { ok: false, error: { code: 'PRODUCT_UNAVAILABLE' } });
  const firstEvidence = evidence[0]; assert.ok(firstEvidence);
  for (const rows of [[], evidence.slice(0, 1), [...evidence, { ...firstEvidence, driverLengthIn: 24 }]]) {
    const ambiguous = fixture(); ambiguous.fitments.wipers = async () => rows;
    assert.deepEqual(await makePrepareCheckoutLink(ambiguous)(request), { ok: false, error: { code: 'FITMENT_UNCONFIRMED' } });
  }
  const failed = fixture(); failed.fitments.wipers = async () => { throw Error('database unavailable'); };
  assert.deepEqual(await makePrepareCheckoutLink(failed)(request), { ok: false, error: { code: 'LINK_UNAVAILABLE' } });
  const messages = ['VEHICLE_UNAVAILABLE', 'PRODUCT_UNAVAILABLE', 'FITMENT_UNCONFIRMED', 'LINK_UNAVAILABLE'].map(code => {
    if (code === 'VEHICLE_UNAVAILABLE' || code === 'PRODUCT_UNAVAILABLE' || code === 'FITMENT_UNCONFIRMED' || code === 'LINK_UNAVAILABLE') return checkoutLinkErrorMessage({ code });
    return '';
  });
  assert.equal(new Set(messages).size, 4); assert.ok(messages.every(Boolean));
});
