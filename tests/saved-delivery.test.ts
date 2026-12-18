import assert from 'node:assert/strict';
import test from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { makeSaveSavedDelivery } from '@/src/application/saved-checkout';
import type { SavedCheckout, SavedDeliveryChange, SavedDeliveryRepository } from '@/src/domain/saved-checkout';
import { makeSavedDeliveryPost, makeSavedCheckoutPay, requestSaveDelivery, savedCheckoutCookie, savedCheckoutSummary } from '@/src/interface/saved-checkout';
import { makeSavedDeliveryRepository } from '@/src/infrastructure/saved-checkout';

const token = 'a'.repeat(43);
const saved: SavedCheckout = {
  order: { orderId: '56acf757-cdce-46d4-a1f1-124d46b25e20', sessionId: 'cs_live_original', stage: '30m', deliveryRevision: 0,
    email: 'sample@example.invalid', shippingAddress: { recipientName: 'Sample Customer', phone: '021 000 0000',
      line1: '12 Example Street', city: 'Auckland', postcode: '0000', country: 'NZ', placeId: 'old-place' } },
  checkout: { checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_live_original', expiresAt: Date.now() + 3_600_000,
    currency: 'nzd', totalMinor: 6900, items: [{ name: 'Wiper blades', quantity: 1, lineTotalMinor: 6900, imageUrl: null }] },
};
const change: SavedDeliveryChange = { orderId: saved.order.orderId, revision: 0,
  shippingAddress: { ...saved.order.shippingAddress, line1: '34 New Street', deliveryNotes: 'Leave by the side door.' } };

function saver(outcome: Awaited<ReturnType<SavedDeliveryRepository['save']>> = 'saved') {
  const writes: SavedDeliveryChange[] = [];
  const run = makeSaveSavedDelivery({ read: async () => ({ ok: true, value: saved }), tokenHash: () => 'hash',
    repository: { async save(hash, command) { assert.equal(hash, 'hash'); writes.push(command); return outcome; } } });
  return { run, writes };
}

test('delivery saves restore new details and revision while preserving the original payment, items and total', async () => {
  const { run, writes } = saver();
  const result = await run(token, change);
  assert.ok(result.ok);
  if (!result.ok) return;
  assert.deepEqual(result.value.order.shippingAddress, change.shippingAddress);
  assert.equal(result.value.order.deliveryRevision, 1);
  assert.equal(result.value.order.email, saved.order.email);
  assert.deepEqual(result.value.checkout, saved.checkout);
  assert.deepEqual(writes, [change]);
});

test('stale versions and another order cannot write delivery details', async () => {
  const { run, writes } = saver();
  assert.deepEqual(await run(token, { ...change, revision: 4 }), { ok: false, error: 'SAVED_CHECKOUT_CHANGED' });
  assert.deepEqual(await run(token, { ...change, orderId: '00000000-0000-4000-8000-000000000001' }), { ok: false, error: 'SAVED_CHECKOUT_CHANGED' });
  assert.deepEqual(writes, []);
  assert.deepEqual(await saver('conflict').run(token, change), { ok: false, error: 'SAVED_CHECKOUT_CHANGED' });
  assert.deepEqual(await saver('unavailable').run(token, change), { ok: false, error: 'SAVED_CHECKOUT_UNAVAILABLE' });
});

test('unknown, paid or unavailable saved checkouts cannot save, and repository errors remain private', async () => {
  const readers: Parameters<typeof makeSaveSavedDelivery>[0]['read'][] = [
    async () => ({ ok: true, value: null }), async () => ({ ok: false, error: 'SAVED_CHECKOUT_UNAVAILABLE' }),
  ];
  for (const read of readers) {
    const run = makeSaveSavedDelivery({ read, tokenHash: () => 'hash', repository: { async save() { throw new Error('Must not write'); } } });
    assert.deepEqual(await run(token, change), { ok: false, error: 'SAVED_CHECKOUT_UNAVAILABLE' });
  }
  const run = makeSaveSavedDelivery({ read: async () => ({ ok: true, value: saved }), tokenHash: () => 'hash',
    repository: { async save() { throw new Error('Private SQL failure'); } } });
  assert.deepEqual(await run(token, change), { ok: false, error: 'SAVED_CHECKOUT_UNAVAILABLE' });
});

function request(body: unknown = change, origin = 'https://nexautoparts.co.nz', cookie = token) {
  return new Request('https://nexautoparts.co.nz/checkout/saved/delivery', { method: 'POST', body: JSON.stringify(body),
    headers: { origin, cookie: `${savedCheckoutCookie}=${cookie}`, 'Content-Type': 'application/json' } });
}

test('delivery endpoint validates ownership, NZ addresses, versions and strict fields before saving', async () => {
  const writes: unknown[] = [];
  const handler = makeSavedDeliveryPost(async (value, command) => {
    assert.equal(value, token); writes.push(command);
    return { ok: true, value: { ...saved, order: { ...saved.order, shippingAddress: command.shippingAddress, deliveryRevision: 1 } } };
  });
  const response = await handler(request());
  assert.equal(response.status, 200);
  const body = await response.text();
  assert.doesNotMatch(body, /checkoutUrl|sessionId|cs_live_/);
  assert.match(body, /34 New Street/);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal((await handler(request(change, 'https://attacker.invalid'))).status, 403);
  assert.equal((await handler(request(change, undefined, 'tampered'))).status, 400);
  assert.equal((await handler(request({ ...change, totalMinor: 1 }))).status, 400);
  assert.equal((await handler(request({ ...change, shippingAddress: { ...change.shippingAddress, country: 'AU' } }))).status, 400);
  assert.equal((await handler(request({ ...change, shippingAddress: { ...change.shippingAddress, postcode: 'bad' } }))).status, 400);
  assert.equal(writes.length, 1);
});

test('delivery endpoint returns explicit conflicts and unavailable states without exposing internal errors', async () => {
  const conflict = makeSavedDeliveryPost(async () => ({ ok: false, error: 'SAVED_CHECKOUT_CHANGED' }));
  const missing = makeSavedDeliveryPost(async () => ({ ok: false, error: 'SAVED_CHECKOUT_UNAVAILABLE' }));
  assert.equal((await conflict(request())).status, 409);
  assert.equal((await missing(request())).status, 503);
});

function form() {
  const value = new FormData();
  for (const [name, text] of Object.entries({ recipientName: 'New Recipient', phone: '021 123 4567', line1: '34 New Street',
    city: 'Auckland', postcode: '1010', deliveryNotes: 'Side door', placeId: 'do-not-reuse', totalMinor: '1' })) value.set(name, text);
  return value;
}

test('client saves only editable shipping fields, strips stale geocoding data and validates the response', async () => {
  const bodies: unknown[] = [];
  const summary = { ...savedCheckoutSummary(saved), shippingAddress: change.shippingAddress, deliveryRevision: 1 };
  const result = await requestSaveDelivery(savedCheckoutSummary(saved), form(), async (url, init) => {
    assert.equal(url, '/checkout/saved/delivery');
    bodies.push(JSON.parse(String(init?.body)));
    return Response.json({ order: summary });
  });
  assert.deepEqual(result, { ok: true, value: summary });
  const encoded = JSON.stringify(bodies);
  assert.match(encoded, /"source":"manual"/);
  assert.doesNotMatch(encoded, /placeId|totalMinor|customerEmail/);
  const invalid = form(); invalid.set('postcode', 'bad');
  assert.equal((await requestSaveDelivery(savedCheckoutSummary(saved), invalid)).ok, false);
  assert.equal((await requestSaveDelivery(savedCheckoutSummary(saved), form(), async () => Response.json({ error: 'Changed' }, { status: 409 }))).ok, false);
  assert.equal((await requestSaveDelivery(savedCheckoutSummary(saved), form(), async () => Response.json({ order: {} }))).ok, false);
  assert.equal((await requestSaveDelivery(savedCheckoutSummary(saved), form(), async () => { throw new Error('Offline'); })).ok, false);
});

test('payment submission requires the saved delivery version displayed to the customer', async () => {
  const handler = makeSavedCheckoutPay(async () => ({ ok: true, value: { ...saved, order: { ...saved.order, deliveryRevision: 1 } } }));
  function pay(revision: number) {
    return new Request('https://nexautoparts.co.nz/checkout/saved/pay', { method: 'POST', body: `order=${saved.order.orderId}&revision=${revision}`,
      headers: { origin: 'https://nexautoparts.co.nz', cookie: `${savedCheckoutCookie}=${token}` } });
  }
  assert.equal((await handler(pay(0))).status, 409);
  assert.equal((await handler(pay(1))).headers.get('location'), saved.checkout.checkoutUrl);
});

test('repository sends a scoped delivery CAS command and validates its result', async () => {
  const db = createClient('https://database.example.invalid', 'synthetic', { global: { async fetch(input, init) {
    assert.match(String(input), /rpc\/save_saved_checkout_delivery/);
    assert.deepEqual(JSON.parse(String(init?.body)), { target_hash: 'hash', target_order: change.orderId,
      expected_revision: 0, target_address: change.shippingAddress });
    return Response.json('saved');
  } } });
  assert.equal(await makeSavedDeliveryRepository(() => db).save('hash', change), 'saved');
});
