import test from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';
import { christmas } from '../src/domain/campaign';
import { computeOrderPricing, calculateCartPricing, calculateOrderTotals, type CouponBenefit, type PricingInputItem } from '../lib/domain/pricing';
import type { CartItem, WiperSet } from '../src/domain/storefront';
import { quoteCoupon } from '../src/domain/coupon';
import { makeValidateCoupon } from '../src/application/coupon';
import { makeCouponHandler } from '../src/interface/coupon';
import { validateCartCoupon } from '../src/interface/cart';
import { CouponBenefitSchema } from '../src/interface/commerce-validation';
import { createStripeCouponAdapter } from '../lib/infrastructure/stripe/coupon.adapter';
import { prepareCheckout } from '../lib/application/checkout/create-checkout-session';
import { trustedFrontPair, trustedLegacyBulb } from '../lib/domain/checkout/trusted-lines';
import { createStripeCheckoutSessionAdapter } from '../lib/infrastructure/stripe/create-checkout-session';
import type { CheckoutServiceDependencies, CheckoutShippingAddress } from '../lib/domain/checkout';

const address: CheckoutShippingAddress = { recipientName: 'Sample Buyer', phone: '0210000000', line1: '1 Example Street', city: 'Auckland', region: 'Auckland', postcode: '1010', country: 'NZ' };
const approved: CouponBenefit = { code: 'SAMPLE10', label: '10% off', percentOff: 10, stackWithChristmas: true };
const pair: PricingInputItem = { productId: 'wiper_set', variantId: 'pair', sku: 'WPFP1626', name: 'Front pair', quantity: 1,
  unitAmountMinor: 5999, regularUnitAmountMinor: 5999, bundleEligible: true, bundleCategory: 'front-wiper-pair', category: 'wiper', attributes: {} };
const bulb: PricingInputItem = { ...pair, productId: 'bulb', variantId: 'NBL5001', sku: 'NBL5001', name: 'H1', unitAmountMinor: 2000,
  regularUnitAmountMinor: 2000, bundleEligible: false, bundleCategory: undefined, category: 'bulb' };
function price(items: PricingInputItem[], coupon: CouponBenefit = approved, destination = address) {
  return computeOrderPricing({ currency: 'nzd', items, coupon, customer: { welcomeRewardEligible: false },
    shipping: { country: 'NZ', promotionalFreeShipping: false, standardShippingMinor: 900, address: destination } });
}
function cart(item: PricingInputItem): CartItem {
  return { productId: item.productId, variantId: item.variantId, sku: item.sku, name: item.name, category: item.category ?? 'wiper',
    qty: item.quantity, price: item.unitAmountMinor / 100, regularPrice: item.regularUnitAmountMinor === undefined ? undefined : item.regularUnitAmountMinor / 100,
    bundleEligible: item.bundleEligible, bundleCategory: item.bundleCategory, attributes: {} };
}

test('only trusted provider metadata opts a coupon into Christmas stacking', async () => {
  let metadata: Record<string, string> = {};
  const stripe = new Stripe('sk_test_synthetic', { httpClient: Stripe.createFetchHttpClient(async () => Response.json({ data: [
    { code: approved.code, coupon: { valid: true, percent_off: 10, metadata } },
  ] })) });
  const adapter = createStripeCouponAdapter(stripe);
  assert.equal((await adapter.resolveCoupon(approved.code))?.stackWithChristmas, undefined);
  metadata = { nexauto_stack_with_christmas: 'false' };
  assert.equal((await adapter.resolveCoupon(approved.code))?.stackWithChristmas, undefined);
  metadata = { nexauto_stack_with_christmas: 'true' };
  assert.deepEqual(await adapter.resolveCoupon(approved.code), approved);
  assert.equal(CouponBenefitSchema.safeParse({ ...approved, stackWithChristmas: 'true' }).success, false);
});

test('approved coupons discount the Christmas merchandise subtotal and keep line totals consistent', t => {
  t.mock.method(Date, 'now', () => christmas.start);
  const result = price([pair, bulb]).result;
  assert.equal(result.couponDiscountMinor, 674);
  assert.equal(result.grandTotalMinor, 6066);
  assert.equal(result.shippingMinor, 0);
  assert.equal(result.welcomeRewardMinor, 0);
  assert.equal(result.lines.reduce((sum, line) => sum + line.totalMinor, 0), 6066);
  assert.equal(result.discounts.filter(line => line.type === 'coupon').length, 1);
  assert.equal(price([{ ...pair, quantity: 2 }]).result.grandTotalMinor, 9612);
  assert.equal(price([{ ...pair, quantity: 3 }]).result.grandTotalMinor, 13499, 'a lower ordinary bundle still wins');
});

test('shipping is based on the stacked merchandise price and a better automatic total remains available', t => {
  t.mock.method(Date, 'now', () => christmas.start);
  const auckland = price([pair]).result;
  assert.equal(auckland.couponDiscountMinor, 534);
  assert.equal(auckland.shippingMinor, 300);
  assert.equal(auckland.grandTotalMinor, 5106);
  const north = price([pair], approved, { ...address, city: 'Wellington', region: 'Wellington', postcode: '6011' }).result;
  assert.equal(north.grandTotalMinor, 5306);
  const south = price([pair], approved, { ...address, city: 'Christchurch', region: 'Canterbury', postcode: '8011' }).result;
  assert.equal(south.grandTotalMinor, 5340);
  assert.equal(south.couponDiscountMinor, 0);
  assert.equal(south.shippingMinor, 0);
  const extra = { ...bulb, sku: 'OTHER', category: 'filter', unitAmountMinor: 216, regularUnitAmountMinor: 216 };
  assert.equal(price([pair, extra]).result.grandTotalMinor, 5000);
  assert.equal(price([pair, { ...extra, unitAmountMinor: 215, regularUnitAmountMinor: 215 }]).result.shippingMinor, 300);
});

test('ordinary coupons and the fixed rain-wiper offer retain their non-stacking behavior', t => {
  t.mock.method(Date, 'now', () => christmas.start);
  for (const coupon of [{ code: 'REGULAR', label: '10%', percentOff: 10 }, { ...approved, stackWithChristmas: false }]) {
    assert.equal(price([pair], coupon).result.grandTotalMinor, 5340);
    assert.equal(price([pair], coupon).result.couponDiscountMinor, 0);
  }
  const fixed = price([pair], { code: 'FIXED', label: 'NZ$9.99 off', amountOffMinor: 999 }).result;
  assert.equal(fixed.grandTotalMinor, 5000); assert.equal(fixed.shippingMinor, 0);
  t.mock.method(Date, 'now', () => christmas.end);
  assert.equal(price([pair]).result.grandTotalMinor, 5399);
});

test('validated quotes carry percentage policy to the cart rather than reusing an ordinary-price cash discount', async t => {
  t.mock.method(Date, 'now', () => christmas.start);
  const quote = quoteCoupon(approved, 79.99); assert.ok(quote);
  assert.equal(quote.discount, 8); assert.deepEqual(quote.benefit, approved);
  const reply = await validateCartCoupon(approved.code, 79.99, undefined, async () => Response.json(quote));
  const lines = [pair, bulb].map(cart);
  const pricing = calculateCartPricing(lines, { couponDiscount: reply.discount, coupon: reply.benefit, destination: address });
  assert.equal(pricing.couponDiscount, 6.74);
  assert.equal(calculateOrderTotals(pricing, reply.discount, address).grandTotal, 60.66);
  await assert.rejects(validateCartCoupon(approved.code, 79.99, undefined, async () => Response.json({ ...quote, benefit: { ...approved, stackWithChristmas: 'true' } })));
  const handler = makeCouponHandler(makeValidateCoupon(() => ({ resolveCoupon: async () => approved })));
  for (const body of [{ code: approved.code, amount: 79.99, benefit: approved }, { code: ['A', 'B'], amount: 79.99 }]) {
    assert.equal((await handler(new Request('https://shop.test/api/coupons/validate', { method: 'POST', body: JSON.stringify(body) }))).status, 400);
  }
});

function dependencies(): CheckoutServiceDependencies {
  const set: WiperSet = { id: 'pair', sku: 'WPFP1626', slug: 'pair', name: 'Front pair', setType: 'front_pair', driverLengthIn: 26,
    passengerLengthIn: 16, rearLengthIn: null, price: 59.99, compareAtPrice: 89, active: true, commerceStatus: 'active', checkoutEnabled: true, purchasable: true, inventoryQuantity: 999 };
  const stock = { id: 'bulb', product_id: 'bulb', sku: 'NBL5001', price: 20, stock: 99, active: true, attributes: {}, product_name: 'H1', category_slug: 'bulb' };
  const forbidden = async () => { throw Error('No real order or payment allowed'); };
  return { products: { loadTrustedCartItems: async items => items.map(item => item.productId === 'wiper_set' ? trustedFrontPair(item, set) : trustedLegacyBulb(item, [stock])) },
    coupons: { resolveCoupon: async () => approved }, customers: { hasExistingOrders: async () => false },
    orders: { createPendingOrder: forbidden, attachStripeSession: forbidden, markCheckoutSessionFailed: forbidden }, payments: { createCheckoutSession: forbidden }, logger: { info() {}, error() {} } };
}

test('trusted checkout and Stripe discount presentation reconcile without creating a real order', async t => {
  t.mock.method(Date, 'now', () => christmas.start);
  const prepared = await prepareCheckout({ checkoutRequestId: 'stacked-synthetic', customer: {}, couponCode: approved.code, welcomeRewardApplied: false,
    siteUrl: 'https://example.invalid', shippingAddress: address, items: [pair, bulb].map(item => ({ ...cart(item), price: 0.01 })) }, dependencies());
  assert.equal(prepared.ok, true); if (!prepared.ok) return;
  assert.equal(prepared.value.paymentInput.pricing.couponDiscountMinor, 674);
  assert.equal(prepared.value.paymentInput.pricing.grandTotalMinor, 6066);
  const requests: URLSearchParams[] = [];
  const stripe = new Stripe('sk_test_synthetic', { httpClient: Stripe.createFetchHttpClient(async (url, init) => {
    requests.push(new URLSearchParams(String(init?.body)));
    return Response.json(String(url).includes('/v1/coupons') ? { id: 'coupon_synthetic' } : { id: 'cs_test_synthetic', url: 'https://checkout.stripe.test/synthetic' });
  }), maxNetworkRetries: 0 });
  await createStripeCheckoutSessionAdapter(stripe).createCheckoutSession({ ...prepared.value.paymentInput, orderId: 'synthetic', orderNumber: null });
  assert.equal(requests[0]?.get('amount_off'), '4834');
  assert.equal(requests[1]?.get('shipping_options[0][shipping_rate_data][fixed_amount][amount]'), '0');
});
