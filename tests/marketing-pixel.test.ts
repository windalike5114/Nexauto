import test from 'node:test';
import assert from 'node:assert/strict';
import { publicMarketingPath, marketingProduct, purchaseEvent, type MarketingEvent } from '../src/domain/marketing';
import { makeTrackMarketing } from '../src/application/marketing';
import { confirmedMarketingPurchase } from '../src/infrastructure/marketing';
import { marketingEventSchema, frameMessageSchema, isMarketingHost } from '../src/interface/marketing';
import { browserMarketingStore, cartMarketing, consentKey, emitMarketing, marketingEventName } from '../src/interface/marketing';
import { initializeMetaPixel, sendMetaPixel } from '../src/interface/marketing';
import { cataloguePagePolicy } from '../src/domain/quota';

const key = 'purchase_' + 'a'.repeat(64);
const purchase = { confirmed: true, live: true, amount: 5999, currency: 'nzd', key };

test('public tracking paths exclude account, checkout, search values and personal URLs', () => {
    for (const path of ['/', '/shop', '/parts', '/cart', '/privacy', '/wipers/WPFP1826', '/products/wiper-pair', '/bulbs/NBL5005']) {
        assert.equal(publicMarketingPath(path), path);
    }
    for (const path of ['/admin/orders/123', '/account', '/checkout', '/checkout/success?session_id=cs_live_secret',
        '/shop?q=buyer@example.com', '/contact?email=a', '/tracking/meta', 'https://example.com', '/products/a%2Fb']) {
        assert.equal(publicMarketingPath(path), null);
    }
});

test('product payloads contain only validated SKU and finite nonnegative NZD value', () => {
    assert.deepEqual(marketingProduct('WPFP1826', 59.99), { name: 'ViewContent', content_ids: ['WPFP1826'], value: 59.99, currency: 'NZD' });
    assert.equal(marketingProduct('SKU', 0)?.value, 0);
    assert.equal(marketingProduct('W 712/95', 20)?.content_ids?.[0], 'W 712/95');
    for (const sku of ['', 'buyer@example.com', 'a'.repeat(101)]) assert.equal(marketingProduct(sku, 1), null);
    for (const price of [-1, NaN, Infinity]) assert.equal(marketingProduct('SKU', price), null);
});

test('the exact measurement frame cannot consume fitment quotas or exempt catalogue paths', () => {
    assert.deepEqual(cataloguePagePolicy('/tracking/meta', true), { catalogue: false, guarded: false });
    assert.deepEqual(cataloguePagePolicy('/tracking/meta/other', true), { catalogue: false, guarded: false });
    assert.deepEqual(cataloguePagePolicy('/shop', true), { catalogue: true, guarded: true });
});

test('purchase requires confirmed live payment with actual currency and integer minor-unit total', () => {
    assert.deepEqual(purchaseEvent(purchase), { name: 'Purchase', value: 59.99, currency: 'NZD', event_id: key });
    assert.equal(purchaseEvent({ ...purchase, amount: 0 })?.value, 0);
    for (const patch of [{ confirmed: false }, { live: false }, { amount: null }, { amount: -1 },
        { amount: NaN }, { amount: 1.5 }, { amount: Number.MAX_SAFE_INTEGER+1 }, { currency: 'usd' },
        { currency: null }, { key: 'cs_live_private' }]) assert.equal(purchaseEvent({ ...purchase, ...patch }), null);
});

function receipt(sessionPatch = {}, confirmed = true) {
    return { paymentConfirmed: confirmed, signedIn: false, order: null,
        session: { id: 'cs_live_verifiedPayment123', status: 'complete', payment_status: 'paid',
            customerEmail: 'private@example.com', customerName: 'Private Buyer', invoiceUrl: 'https://invoice.example/private',
            amountTotal: 5500, currency: 'nzd', ...sessionPatch } };
}

test('server receipt mapper excludes personal data and uses stable hashed provider identity', () => {
    const event = confirmedMarketingPurchase(receipt());
    assert.equal(event?.value, 55);
    assert.match(event?.event_id ?? '', /^purchase_[a-f0-9]{64}$/);
    assert.deepEqual(confirmedMarketingPurchase(receipt()), event);
    const output = JSON.stringify(event);
    for (const value of ['private@example.com', 'Private Buyer', 'invoice.example', 'cs_live_']) assert.equal(output.includes(value), false);
    assert.equal(confirmedMarketingPurchase({ ...receipt(), session: null }), null);
    for (const patch of [{ id: 'cs_test_verifiedPayment123' }, { status: 'open' }, { payment_status: 'unpaid' },
        { amountTotal: null }, { currency: 'usd' }, { amountTotal: undefined, currency: undefined }]) {
        assert.equal(confirmedMarketingPurchase(receipt(patch)), null);
    }
    assert.equal(confirmedMarketingPurchase(receipt({}, false)), null);
});

test('event boundary rejects added PII, invalid purchase claims and sensitive page routes', () => {
    assert.equal(marketingEventSchema.safeParse(purchaseEvent(purchase)).success, true);
    for (const event of [{ name: 'Purchase' }, { name: 'Purchase', value: 1, currency: 'NZD', event_id: 'raw-order' },
        { name: 'PageView', email: 'private@example.com' }, { name: 'PageView', page_path: '/account' },
        { name: 'PageView', page_path: '/shop?email=private' }, { name: 'ViewContent', content_ids: ['private@example.com'] },
        { name: 'AddToCart', value: Infinity }, { name: 'AddToCart', currency: 'USD' }]) {
        assert.equal(marketingEventSchema.safeParse(event).success, false);
    }
    assert.equal(frameMessageSchema.safeParse({ type: 'meta-init', fbclid: 'valid_click-123' }).success, true);
    assert.equal(frameMessageSchema.safeParse({ type: 'meta-event', event: { name: 'PageView', page_path: '/shop' } }).success, true);
    for (const value of [{ type: 'meta-init', fbclid: 'private@example.com' }, { type: 'meta-init', email: 'private' },
        { type: 'meta-event', event: { name: 'Purchase' } }, { type: 'unknown' }]) {
        assert.equal(frameMessageSchema.safeParse(value).success, false);
    }
    for (const host of ['nexautoparts.co.nz', 'www.nexautoparts.co.nz']) assert.equal(isMarketingHost(host), true);
    for (const host of ['localhost', 'nexautoparts.co.nz.evil.example', 'preview.vercel.app']) assert.equal(isMarketingHost(host), false);
});

test('delivery claims a purchase once, retries failed handoff and contains transport/storage faults', () => {
    const claimed = new Set<string>();
    const events: MarketingEvent[] = [];
    const store = { claim(id: string) { if (claimed.has(id)) return false; claimed.add(id); return true; }, release(id: string) { claimed.delete(id); } };
    const track = makeTrackMarketing({ send(event) { events.push(event); return true; } }, store);
    const event = purchaseEvent(purchase);
    assert.ok(event);
    assert.deepEqual(track(event), { ok: true, value: true });
    assert.deepEqual(track(event), { ok: true, value: false });
    assert.equal(events.length, 1);
    assert.deepEqual(track({ name: 'PageView' }), { ok: true, value: true });
    const fresh = { ...event, event_id: 'purchase_' + 'b'.repeat(64) };
    assert.deepEqual(makeTrackMarketing({ send: () => false }, store)(fresh), { ok: true, value: false });
    assert.equal(claimed.has(fresh.event_id), false);
    assert.deepEqual(makeTrackMarketing({ send() { throw Error('blocked'); } }, store)(fresh), { ok: false, error: { code: 'MARKETING_UNAVAILABLE' } });
    assert.equal(claimed.has(fresh.event_id), false);
    assert.deepEqual(makeTrackMarketing({ send() { throw Error('blocked'); } }, store)({ name: 'PageView' }), { ok: false, error: { code: 'MARKETING_UNAVAILABLE' } });
    const broken = { claim() { throw Error('storage blocked'); }, release() { throw Error('blocked'); } };
    assert.equal(makeTrackMarketing({ send: () => true }, broken)(fresh).ok, false);
    const releaseBroken = { claim: () => true, release() { throw Error('blocked'); } };
    assert.equal(makeTrackMarketing({ send: () => false }, releaseBroken)(fresh).ok, false);
});

function withBrowser(action: (storage: Map<string, string>, events: Event[]) => void) {
    const names = ['window', 'localStorage'];
    const saved = names.map(name => Object.getOwnPropertyDescriptor(globalThis, name));
    const storage = new Map<string, string>();
    const events: Event[] = [];
    Object.defineProperty(globalThis, 'window', { configurable: true, value: { dispatchEvent(event: Event) { events.push(event); return true; } } });
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value), removeItem: (key: string) => storage.delete(key),
    } });
    try { action(storage, events); } finally {
        names.forEach((name, index) => {
            const descriptor = saved[index];
            if (descriptor) Object.defineProperty(globalThis, name, descriptor);
            else Reflect.deleteProperty(globalThis, name);
        });
    }
}

test('consent gates emission and deduplication survives adapter recreation and page refresh', () => withBrowser((storage, events) => {
    emitMarketing({ name: 'PageView' });
    storage.set(consentKey, 'denied');
    emitMarketing({ name: 'PageView' });
    assert.equal(events.length, 0);
    storage.set(consentKey, 'granted');
    emitMarketing({ name: 'PageView', page_path: '/shop' });
    assert.equal(events[0]?.type, marketingEventName);
    emitMarketing({ name: 'PageView', page_path: '/checkout/success' });
    assert.equal(events.length, 1);
    const first = browserMarketingStore();
    assert.equal(first.claim(key), true);
    assert.equal(browserMarketingStore().claim(key), false);
    first.release(key);
    assert.equal(browserMarketingStore().claim(key), true);
    cartMarketing('AddToCart', []);
    assert.equal(events.length, 1);
    cartMarketing('AddToCart', [{ sku: 'WPFP1826', price: 59.99, qty: 2 }]);
    assert.equal(events.length, 2);
}));

test('browser storage errors never interrupt a purchase or cart action', () => {
    const saved = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Error('blocked'); } });
    try { assert.doesNotThrow(() => emitMarketing({ name: 'PageView' })); }
    finally { if (saved) Object.defineProperty(globalThis, 'localStorage', saved); else Reflect.deleteProperty(globalThis, 'localStorage'); }
});

test('pixel bootstrap queues only explicit events, disables automatic collection and loads SDK once', () => {
    const savedWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
    const savedDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
    const target: { fbq?: ((...args: unknown[]) => void) & { queue?: unknown[][] } } = {};
    const scripts: object[] = [];
    Object.defineProperty(globalThis, 'window', { configurable: true, value: target });
    Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => ({}), head: { appendChild(script: object) { scripts.push(script); } } } });
    try {
        initializeMetaPixel('1615532242770350');
        initializeMetaPixel('1615532242770350');
        assert.equal(scripts.length, 1);
        assert.deepEqual(target.fbq?.queue?.slice(0, 2), [['set', 'autoConfig', false, '1615532242770350'], ['init', '1615532242770350']]);
        sendMetaPixel({ name: 'PageView', page_path: '/shop' });
        const event = purchaseEvent(purchase);
        assert.ok(event);
        sendMetaPixel(event);
        assert.deepEqual(target.fbq?.queue?.at(-1), ['track', 'Purchase', { value: 59.99, currency: 'NZD' }, { eventID: key }]);
        const calls: unknown[][] = [];
        Object.defineProperty(target.fbq, 'callMethod', { value: (...args: unknown[]) => calls.push(args) });
        sendMetaPixel({ name: 'PageView' });
        assert.equal(calls.length, 1);
    } finally {
        if (savedWindow) Object.defineProperty(globalThis, 'window', savedWindow); else Reflect.deleteProperty(globalThis, 'window');
        if (savedDocument) Object.defineProperty(globalThis, 'document', savedDocument); else Reflect.deleteProperty(globalThis, 'document');
    }
});
