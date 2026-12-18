import {success} from './helpers/result';
import test from 'node:test';
import { mockRegularTradingDate } from './helpers/regular-trading-date';
import assert from 'node:assert/strict';
import { commercialOffer, canonicalCommercialSku, resolveCommercialAlias, isManagedSku, matchesCommercialIdentity, cartLookupIdentity, evaluateCommercialCart, type CommercialProduct } from '../src/domain/commerce';
import { makeCommercialAccess } from '../src/application/commerce';
import { commercialPresentation, commercialAvailability, trustedCommercialLine, createCartRefreshHandler, parseCommercialAdminForm } from '../src/interface/commerce';
import { parseCommercialRows } from '../src/infrastructure/commerce';
import { resolveCommercialCart } from '../lib/queries/commercial-cart';
import {createCheckoutSession} from "../lib/application/checkout/create-checkout-session";
import {type CheckoutServiceDependencies, type PendingCheckoutOrderInput} from "@/lib/domain/checkout";
import type { CartItem } from '@/src/domain/storefront';
const productId = '11111111-1111-4111-8111-111111111111', variantId = '22222222-2222-4222-8222-222222222222';
const product = (changes: Partial<CommercialProduct> = {}): CommercialProduct => ({
    productId, variantId, sku: 'NOF1748', category: 'filter', name: 'Filter', price: 40, stock: 3,
    productActive: true, variantActive: true, visibilityStatus: 'public', contentStatus: 'approved', commerceStatus: 'active', checkoutEnabled: true,
    attributes: { supplier_ref: 'R2703P' }, ...changes,
});
const line = { productId, variantId, qty: 1 };
const legacy = { productId: 'oil_filter', variantId: 'NOF1748', qty: 1 };
const access = (products: CommercialProduct[]) => makeCommercialAccess({ find: async () => products });
mockRegularTradingDate();

test('A07/A08: published status, variant state and ordering gates share one policy', () => {
    assert.equal(commercialOffer(product()).purchasable, true);
    for (const change of [{ productActive: false }, { variantActive: false }, { visibilityStatus: 'internal' as const }, { contentStatus: 'review' as const }, { contentStatus: 'rejected' as const }]) {
        const offer = commercialOffer(product(change));
        assert.equal(offer.purchasable, false);
        assert.equal(offer.reason, 'not-published');
    }
    for (const change of [{ commerceStatus: 'discontinued' as const }, { checkoutEnabled: false }, { price: 0 }])
        assert.equal(commercialOffer(product(change)).reason, 'ordering-disabled');
    assert.equal(commercialOffer(product({ stock: 0 })).reason, 'out-of-stock');
});
test('A12: the existing warehouse stock field remains authoritative, including the owner-approved default 999', () => {
    const offer = commercialOffer(product({ stock: 999 }));
    assert.equal(offer.purchasable, true);
    assert.equal(offer.inventoryQuantity, 999);
    assert.equal(offer.maxQuantity, 99);
    assert.equal(commercialPresentation(offer).variant.stock, 999);
    assert.equal(commercialAvailability(offer), 'https://schema.org/InStock');
    const empty = commercialOffer(product({ stock: 0 }));
    assert.equal(empty.purchasable, false);
    assert.equal(commercialAvailability(empty), 'https://schema.org/OutOfStock');
});
test('A10: stable SKU and three former W-suffixed reference URLs resolve exactly; ambiguous aliases fail', () => {
    const rows = [{ sku: 'NBP1212', supplierRef: 'DB1849' }, { sku: 'NBP1252', supplierRef: 'DB2193' }, { sku: 'NBP1524', supplierRef: 'DB1405' }];
    for (const row of rows) {
        assert.equal(resolveCommercialAlias(row.supplierRef + 'W', rows)?.sku, row.sku);
        assert.equal(resolveCommercialAlias('brake-pad-' + row.sku.toLowerCase(), rows)?.sku, row.sku);
    }
    assert.equal(canonicalCommercialSku(' DB-1849W '), 'DB1849');
    assert.equal(resolveCommercialAlias('DB1849', [...rows, { sku: 'NBP1999', supplierRef: 'DB1849' }]), null);
    const first = rows[0];
    assert.ok(first);
    assert.equal(resolveCommercialAlias('NBP1212', [first, first]), null);
    assert.equal(resolveCommercialAlias('%broken', rows), null);
    assert.equal(resolveCommercialAlias('DB18', rows), null);
    assert.equal(isManagedSku('NOF1748'), true);
    assert.equal(isManagedSku('NOF1748W'), false);
});
test('A10/A11: new identities and old SKU carts map to the same variant; wrong products and categories fail', () => {
    assert.equal(matchesCommercialIdentity(line, product()), true);
    assert.equal(matchesCommercialIdentity(legacy, product()), true);
    assert.equal(matchesCommercialIdentity({ ...legacy, productId: 'brake_pad' }, product()), false);
    assert.equal(matchesCommercialIdentity({ ...line, productId: 'another' }, product()), false);
    assert.equal(matchesCommercialIdentity({ productId: 'brake_pad', variantId: 'NBP1200', qty: 1 }, product({ category: 'brake-pad', sku: 'NBP1200' })), true);
    assert.deepEqual(cartLookupIdentity([line, legacy, { productId: 'wiper_set', variantId: 'not-a-uuid', qty: 1 }]), { skus: ['NOF1748'], variantIds: [variantId] });
});
test('A07/A11: repeated SKU lines share stock, manual parts stay supported and unknown mappings fail closed', async () => {
    assert.equal((await access([product()]).cart([line, legacy])).ok, true);
    assert.deepEqual(await access([product()]).cart([{ ...line, qty: 2 }, { ...legacy, qty: 2 }]), { ok: false, error: 'PRODUCT_UNAVAILABLE' });
    for (const qty of [0, -1, 1.5, 100])
        assert.equal((await access([product()]).cart([{ ...line, qty }])).ok, false);
    assert.equal((await access([]).cart([legacy])).ok, false);
    assert.equal((await access([]).cart([{ ...line, sku: 'NOF1748' }])).ok, false);
    assert.equal((await access([product({ stock: 999 })]).cart([{ ...line, qty: 70 }, { ...legacy, qty: 70 }])).ok, true);
    assert.equal((await access([product()]).cart([{ ...line, productId: 'tampered' }])).ok, false);
    assert.equal((await access([product({ contentStatus: 'review' })]).cart([line])).ok, false);
    assert.deepEqual(evaluateCommercialCart([{ productId: 'wiper_set', variantId: 'kit', qty: 1 }], []), [{ index: 0, managed: false, offer: null, available: false }]);
    assert.deepEqual(await access([]).cart([]), { ok: true, value: new Map() });
});
test('A09: current price replaces client values, trusted identity replaces legacy IDs, and snapshots remain unchanged', async () => {
    let price = 40;
    const reader = makeCommercialAccess({ find: async () => [product({ price })] });
    const original = { ...legacy, price: 1, name: 'spoofed', attributes: { fits: 'true', stock: 999 } };
    const before = JSON.stringify(original);
    const first = await reader.cart([original]);
    assert.ok(first.ok);
    const firstOffer = first.value.get(0);
    assert.ok(firstOffer);
    const trusted = trustedCommercialLine(original, firstOffer);
    assert.equal(trusted.price, 40);
    assert.equal(trusted.productId, productId);
    assert.equal(trusted.variantId, variantId);
    assert.equal(trusted.attributes.fits, undefined);
    assert.equal(trusted.attributes.stock, undefined);
    price = 45;
    const next = await reader.offers(['NOF1748']);
    assert.ok(next.ok);
    assert.equal(next.value[0]?.price, 45);
    assert.equal(trusted.price, 40);
    assert.equal(JSON.stringify(original), before);
});
test('commercial use cases expose safe mapping conflicts and repository failures', async () => {
    const duplicate = [product(), product({ variantId: '33333333-3333-4333-8333-333333333333' })];
    assert.deepEqual(await access(duplicate).offers(['NOF1748']), { ok: false, error: 'MAPPING_CONFLICT' });
    assert.deepEqual(await access(duplicate).cart([line]), { ok: false, error: 'MAPPING_CONFLICT' });
    const broken = makeCommercialAccess({ find: async () => { throw new Error('secret SQL'); } });
    for (const result of [await broken.offers([]), await broken.cart([line])])
        assert.deepEqual(result, { ok: false, error: 'CATALOGUE_UNAVAILABLE' });
});
test('database boundary rejects invalid money, malformed identities and mismatched SKU/category relationships', () => {
    const row = { id: variantId, product_id: productId, sku: 'NOF1748', price: '40.00', stock: 999, active: true, attributes: {}, products: { id: productId, name: 'Filter', category_slug: 'filter', active: true, visibility_status: 'public', content_status: 'approved', commerce_status: 'active', checkout_enabled: true } };
    assert.equal(parseCommercialRows([row])[0]?.price, 40);
    for (const change of [{ price: 'NaN' }, { price: -1 }, { stock: -1 }, { product_id: variantId }, { products: { ...row.products, category_slug: 'brake-pad' } }])
        assert.throws(() => parseCommercialRows([{ ...row, ...change }]));
    assert.equal(trustedCommercialLine(line, commercialOffer(product({ attributes: { verified: true, size: 3 } }))).attributes.verified, undefined);
});
const post = (body: unknown, headers: Record<string, string> = {}) => new Request('http://localhost/api/cart/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
test('cart refresh returns only requested public fields, fresh prices and explicit unavailable states', async () => {
    const handler = createCartRefreshHandler(access([product()]));
    const response = await handler(post({ lines: [legacy] }));
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control') ?? '', /no-store/);
    const data = await response.json();
    assert.equal(data.lines[0].item.price, 40);
    assert.equal(data.lines[0].item.stock, undefined);
    assert.equal(data.lines[0].item.attributes, undefined);
    assert.equal((await (await createCartRefreshHandler(access([]))(post({ lines: [legacy] }))).json()).lines[0].available, false);
    assert.equal((await createCartRefreshHandler(access([product()]))(post({ lines: [{ ...line, productId: 'wrong' }] }))).status, 200);
});
test('cart refresh input bounds and storage failures cannot be used to export a catalogue or leak errors', async () => {
    const handler = createCartRefreshHandler(access([]));
    for (const body of [{ lines: [], all: true }, { lines: Array(101).fill(line) }, { lines: [{ ...line, qty: 0 }] }, { lines: [{ ...line, price: 1 }] }])
        assert.equal((await handler(post(body))).status, 400);
    assert.equal((await handler(post({ lines: [] }, { 'sec-fetch-site': 'cross-site' }))).status, 403);
    assert.equal((await handler(post({ lines: [] }, { 'Content-Type': 'text/plain' }))).status, 415);
    assert.equal((await handler(new Request('http://localhost', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'x'.repeat(16385) }))).status, 413);
    assert.equal((await handler(new Request('http://localhost', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' }))).status, 400);
    const failure = await createCartRefreshHandler(makeCommercialAccess({ find: async () => { throw new Error('secret'); } }))(post({ lines: [line] }));
    assert.equal(failure.status, 503);
    assert.doesNotMatch(await failure.text(), /secret/);
});
function form(values: Record<string, string>) {
    const result = new FormData();
    for (const [key, value] of Object.entries({ variantId, price: '40', stock: '999', ...values }))
        result.set(key, value);
    return result;
}
test('admin price and stock edits use the existing warehouse fields and reject invalid quantities or prices', () => {
    for (const values of [{ stock: '-1' }, { stock: '1.5' }, { price: '-1' }, { price: 'NaN' }])
        assert.throws(() => parseCommercialAdminForm(form(values)));
    assert.equal(parseCommercialAdminForm(form({ price: '0' })).price, 0);
    assert.deepEqual(parseCommercialAdminForm(form({ active: 'on' })), { id: variantId, price: 40, stock: 999, active: true });
    assert.equal(parseCommercialAdminForm(form({})).active, false);
});
test('A08/A09/A11: checkout adapter rejects unavailable managed products before order/payment and replaces forged price/fitment fields', async () => {
    const item: CartItem = { ...legacy, sku: 'client-spoof', name: 'Client name', category: 'wrong', price: 1, attributes: { fits: 'true' }, lineId: 'keep-line' };
    const persisted: PendingCheckoutOrderInput[] = [];
    let payments = 0;
    const run = async (record: CommercialProduct) => {
        const dependencies: CheckoutServiceDependencies = {
            products: { loadTrustedCartItems: async (items) => [...(await resolveCommercialCart(items, access([record]))).values()] },
            customers: { hasExistingOrders: async () => false }, coupons: { resolveCoupon: async () => null },
            orders: { createPendingOrder: async (input) => { persisted.push(input); return { id: 'synthetic-order', orderNumber: 'FIXTURE-1' }; }, attachStripeSession: async () => { }, markCheckoutSessionFailed: async () => { } },
            payments: { createCheckoutSession: async () => { payments++; return { sessionId: 'fixture-session', checkoutUrl: 'https://payment.invalid' }; } },
            logger: { info() { }, error() { } },
        };
        return createCheckoutSession({ checkoutRequestId: 'fixture-only', items: [item], customer: { email: null, userId: null }, siteUrl: 'http://localhost', shippingAddress: { recipientName: 'Synthetic', phone: '0210000000', line1: 'Fixture Street', city: 'Auckland', region: 'Auckland', postcode: '1010', country: 'NZ', source: 'manual' } }, dependencies);
    };
    for (const change of [{ contentStatus: 'review' as const }, { checkoutEnabled: false }, { variantActive: false }, { stock: 0 }])
        await assert.equal((await run(product(change))).ok,false);
    assert.equal(persisted.length, 0);
    assert.equal(payments, 0);
    success(await run(product()));
    assert.equal(persisted.length, 1);
    assert.equal(payments, 1);
    const trusted = persisted[0]?.items[0]?.cartItem;
    assert.ok(trusted);
    assert.equal(trusted.price, 40);
    assert.equal(trusted.productId, productId);
    assert.equal(trusted.variantId, variantId);
    assert.equal(trusted.attributes.fits, undefined);
    assert.equal(trusted.lineId, 'keep-line');
});
