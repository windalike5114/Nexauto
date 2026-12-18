import test from 'node:test';
import assert from 'node:assert/strict';
import type {CartItem} from '@/src/domain/storefront';
import type {MarketingEvent} from '@/src/domain/marketing';
import {marketingCheckoutEvent} from '@/src/domain/marketing';
import {christmas} from '@/src/domain/campaign';
import {calculateCartPricing, calculateOrderTotals} from '@/lib/domain/pricing';
import {makeMarketingMeasurement} from '@/src/interface/marketing';

test('checkout measurement follows current discounts instead of a stale stored cart price', t => {
    t.mock.method(Date, 'now', () => christmas.start);
    const line = (sku: string, price: number): CartItem => ({productId: 'wiper_set', variantId: sku,
        sku, name: sku, price, qty: 1, category: 'wiper', attributes: {},
        bundleEligible: true, bundleCategory: 'front-wiper-pair'});
    const items = [line('WPFP2418', 59.99), line('WPFP1426', 53.4)];
    const totals = calculateOrderTotals(calculateCartPricing(items));
    assert.equal(totals.grandTotal, 106.8);
    assert.deepEqual(marketingCheckoutEvent(items, totals.subtotal - totals.discount), {
        name: 'InitiateCheckout', content_ids: ['WPFP2418', 'WPFP1426'], value: 106.8, currency: 'NZD',
    });
    assert.equal(marketingCheckoutEvent(items, 50.005).value, 50.01);
    assert.equal(marketingCheckoutEvent(items, 0).value, 0);
});

test('loading and fit-only refreshes do not emit a second result for the same selected vehicle', () => {
    const sent: MarketingEvent[] = [];
    const measure = makeMarketingMeasurement(event => {sent.push(event);});
    const match: MarketingEvent = {name: 'FitmentMatched', match_count: 1, content_category: 'wipers'};
    measure(null, 'toyota:corolla:2015:wipers');
    measure(match, 'toyota:corolla:2015:wipers');
    measure(null, 'toyota:corolla:2015:wipers');
    measure({...match}, 'toyota:corolla:2015:wipers');
    assert.equal(sent.length, 1);
    measure(match, 'honda:civic:2015:wipers');
    measure({...match, content_category: 'filters'}, 'honda:civic:2015:filters');
    assert.equal(sent.length, 3);
});

test('unkeyed actions remain repeatable and a failed send can be retried', () => {
    let attempts = 0;
    const measure = makeMarketingMeasurement(() => {
        attempts++;
        if (attempts === 1) throw new Error('temporary');
    });
    const event: MarketingEvent = {name: 'ViewContent', value: 53.4, currency: 'NZD'};
    assert.throws(() => measure(event, 'product'), /temporary/);
    measure(event, 'product');
    measure(event, 'product');
    assert.equal(attempts, 2);
    measure(event); measure(event);
    assert.equal(attempts, 4);
});
