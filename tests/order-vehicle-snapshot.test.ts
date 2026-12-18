import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import type { VehicleApplication, VehicleContext } from '../src/domain/vehicle';
import type { CartItem } from '../src/domain/storefront';
import type { CheckoutServiceDependencies } from '../lib/domain/checkout';
import { snapshotOrderVehicle } from '../src/domain/order-vehicle';
import { readOrderVehicle, orderVehicleSnapshotSchema } from '../src/interface/order-vehicle';
import { vehicleCartAttributes } from '../lib/domain/cart';
import { decodeCartSelection } from '../src/interface/commerce-validation';
import { prepareCheckout } from '../lib/application/checkout/create-checkout-session';
import { validateCatalogueSelections } from '../lib/application/checkout/catalogue-selection';
import { buildCheckoutDraft } from '../src/infrastructure/checkout';
import { success } from './helpers/result';

const id = 'ap_00000000000000000001';
const otherId = 'ap_00000000000000000002';
const vehicle: VehicleContext = {
  makeId: 'mk_00000000000000000001', modelId: 'md_00000000000000000001',
  make: 'HONDA', model: 'CIVIC', year: '2015', applicationId: id, applicationIds: [id],
  versionLabel: 'Hatchback · 1.8L Petrol · FWD',
};
const app: VehicleApplication = {
  id, seriesId: 'series-fk2', seriesName: 'FK2', powertrainId: 'engine-r18z4',
  engine: '1.8L Petrol 4-cyl — R18Z4', variantId: 'variant-hatch',
  variantName: 'Hatchback FWD', bodyStyle: 'Hatchback', driveType: 'FWD', vehicleClass: 'Passenger',
};
const address = { recipientName: 'Test buyer', phone: '0211234567', line1: '1 Example Road',
  suburb: '', city: 'Auckland', region: 'Auckland', postcode: '1010', country: 'NZ', source: 'manual' };

function line(context: VehicleContext | null = vehicle): CartItem {
  return { productId: 'oil_filter', variantId: 'filter', sku: 'NOF1700', name: 'Filter', category: 'oil-filter',
    price: 40, qty: 1, attributes: { ...vehicleCartAttributes(context), vehicle_engine: 'FORGED', vehicle_variant: 'FORGED' } };
}

function dependencies(): CheckoutServiceDependencies {
  return {
    products: { async loadTrustedCartItems(items) { return items.map(item => ({ ...item, price: 40, attributes: {} })); } },
    selections: { decode: decodeCartSelection, async resolve(context) {
      const selected = context.applicationIds?.includes(otherId) ? [{ ...app, id: otherId, seriesName: 'FK1', engine: 'Other engine', variantName: 'Other variant' }] : [app];
      return { vehicle: { ...vehicle, applicationId: selected[0].id, applicationIds: selected.map(app => app.id) },
        applications: selected, entries: [{ sku: 'NOF1700', status: 'fits' }] };
    } },
    customers: { async hasExistingOrders() { return false; } },
    orders: { async createPendingOrder() { throw Error('Unexpected write'); }, async attachStripeSession() { throw Error('Unexpected write'); }, async markCheckoutSessionFailed() { throw Error('Unexpected write'); } },
    coupons: { async resolveCoupon() { return null; } }, payments: { async createCheckoutSession() { throw Error('Unexpected payment'); } },
    logger: { info() {}, error() {} },
  };
}

function command(items = [line()]) {
  return { checkoutRequestId: 'snapshot-test', items, customer: { email: 'example@example.test', userId: null },
    siteUrl: 'https://example.test', shippingAddress: { ...address, country: 'NZ', source: 'manual' } };
}

test('exact checkout snapshot preserves canonical series, engine, variant and identities independently', () => {
  const snapshot = snapshotOrderVehicle(vehicle, [app]);
  assert.equal(snapshot.selection, 'exact');
  assert.equal(snapshot.series, 'FK2');
  assert.equal(snapshot.engine, app.engine);
  assert.equal(snapshot.variant, 'Hatchback FWD');
  assert.equal(snapshot.applicationId, id);
  assert.equal(snapshot.applications[0]?.engineId, app.powertrainId);
  assert.equal(orderVehicleSnapshotSchema.safeParse(snapshot).success, true);
  app.seriesName = 'changed catalogue';
  assert.equal(snapshot.series, 'FK2');
  assert.equal(snapshot.applications[0]?.series, 'FK2');
  app.seriesName = 'FK2';
});

test('quick range saves every candidate without inventing a first application or confirmed fields', () => {
  const snapshot = snapshotOrderVehicle({ ...vehicle, applicationId: undefined, variantGroup: 'group' },
    [{ ...app, id: otherId, seriesName: 'FK1', engine: 'Other engine', variantName: 'Other variant' }, app]);
  assert.equal(snapshot.selection, 'range');
  assert.equal(snapshot.applicationId, null);
  assert.equal(snapshot.series, null);
  assert.equal(snapshot.engine, null);
  assert.equal(snapshot.variant, null);
  assert.deepEqual(snapshot.applications.map(app => app.id), [id, otherId]);
  const view = readOrderVehicle({ selection: snapshot }, {});
  assert.equal(view?.applications[1]?.series, 'FK1');
  assert.equal(view?.selection, 'range');
});

test('unknown catalogue details stay unrecorded while shared range details remain available', () => {
  const missing = snapshotOrderVehicle({ ...vehicle, versionLabel: undefined }, [{ ...app, seriesName: 'Unknown', engine: '', variantName: 'N/A' }]);
  assert.equal(missing.series, null);
  assert.equal(missing.engine, null);
  assert.equal(missing.variant, null);
  assert.equal(missing.versionLabel, null);
  const shared = snapshotOrderVehicle(vehicle, [app, { ...app, id: otherId }]);
  assert.equal(shared.series, 'FK2');
  assert.equal(shared.engine, app.engine);
  assert.equal(shared.variant, app.variantName);
  assert.equal(readOrderVehicle({ selection: missing }, {})?.series, null);
});

test('checkout rebuilds snapshot from the server catalogue rather than client labels or snapshot claims', async () => {
  const input = line();
  input.attributes.vehicle_snapshot = JSON.stringify({ series: 'FORGED', engine: 'FORGED', variant: 'FORGED' });
  const verified = success(await validateCatalogueSelections([input], dependencies().selections ?? { decode: () => null, resolve: async () => null }));
  assert.equal(verified.get(0)?.vehicleSnapshot?.engine, app.engine);
  assert.equal(verified.get(0)?.vehicleSnapshot?.variant, app.variantName);
  const manual = success(await validateCatalogueSelections([{ ...input, attributes: { vehicle_snapshot: 'FORGED' } }], dependencies().selections ?? { decode: () => null, resolve: async () => null }));
  assert.equal(manual.get(0)?.vehicleSnapshot, null);
});

test('prepare checkout through persistence draft and admin parsing retains per-item vehicles for a mixed order', async () => {
  const items = [line(), line({ ...vehicle, applicationId: otherId, applicationIds: [otherId] })];
  const prepared = success(await prepareCheckout(command(items), dependencies()));
  const draft = buildCheckoutDraft(prepared.pendingOrderInput, prepared.paymentInput);
  assert.ok(prepared.paymentInput.items.every(item => item.vehicleSnapshot === undefined));
  const rows = z.array(z.object({ vehicle_snapshot: z.record(z.string(), z.unknown()), attributes: z.record(z.string(), z.unknown()) })).parse(JSON.parse(draft.itemsJson));
  assert.equal(rows.length, 2);
  assert.equal(rows[0]?.vehicle_snapshot.series, 'FK2');
  assert.equal(rows[0]?.vehicle_snapshot.engine, app.engine);
  assert.equal(rows[0]?.vehicle_snapshot.variant, app.variantName);
  const first = rows[0], second = rows[1];
  assert.ok(first && second);
  assert.equal(readOrderVehicle(first.vehicle_snapshot, first.attributes)?.series, 'FK2');
  assert.equal(readOrderVehicle(second.vehicle_snapshot, second.attributes)?.series, 'FK1');
  const stored = z.object({ items_snapshot: z.object({ items: z.array(z.object({ vehicle_snapshot: z.object({ engine: z.string() }) })) }) }).parse(JSON.parse(draft.orderJson));
  assert.equal(stored.items_snapshot.items[0]?.vehicle_snapshot.engine, app.engine);
});

test('manual purchase and historical orders never acquire fabricated precise vehicle details', async () => {
  const prepared = success(await prepareCheckout(command([line(null)]), dependencies()));
  assert.equal(prepared.pendingOrderInput.items[0]?.vehicleSnapshot, null);
  assert.equal(readOrderVehicle({}, {}), null);
  const legacy = readOrderVehicle({}, { vehicle_make: 'Toyota', vehicle_model: 'Corolla', vehicle_year: '2012', vehicle_body: 'Sedan', vehicle_series: 'NZE151', vehicle_engine: '1NZ-FE', vehicle_variant: 'Sedan FWD' });
  assert.equal(legacy?.selection, 'legacy');
  assert.equal(legacy?.series, 'NZE151');
  assert.equal(legacy?.engine, '1NZ-FE');
  assert.equal(legacy?.variant, 'Sedan FWD');
  assert.equal(legacy?.body, 'Sedan');
  assert.equal(readOrderVehicle({ make: 'Toyota', model: 'Corolla', year: 2012 }, {})?.engine, null);
  assert.equal(readOrderVehicle({ selection: { version: 999 }, label: 'Old vehicle' }, {})?.label, 'Old vehicle');
});

test('malformed and inconsistent stored snapshots fall back to recorded history without trusting candidate claims', () => {
  const snapshot = snapshotOrderVehicle(vehicle, [app]);
  for (const selection of [{ ...snapshot, applicationId: 'wrong' }, { ...snapshot, selection: 'range' },
    { ...snapshot, applications: [snapshot.applications[0], snapshot.applications[0]] }]) {
    assert.equal(orderVehicleSnapshotSchema.safeParse(selection).success, false);
    assert.equal(readOrderVehicle({ selection }, {})?.selection, undefined);
  }
});
