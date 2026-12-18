import assert from 'node:assert/strict';
import test from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { makeReadSavedCheckout } from '@/src/application/saved-checkout';
import type { SavedCheckout, SavedCheckoutOrder } from '@/src/domain/saved-checkout';
import type { FollowupCheckout } from '@/src/domain/checkout-followup';
import { createSavedCheckoutLink, makeSavedCheckoutRepository, savedCheckoutTokenHash } from '@/src/infrastructure/saved-checkout';
import { makeSavedCheckoutEntry, makeSavedCheckoutPay, savedCheckoutCookie, savedCheckoutSummary, savedCheckoutToken } from '@/src/interface/saved-checkout';

const token = 'a'.repeat(43), now = Date.now();
const order: SavedCheckoutOrder = {
  orderId: '56acf757-cdce-46d4-a1f1-124d46b25e20', sessionId: 'cs_live_original', stage: '30m', email: 'sample@example.invalid', deliveryRevision: 0,
  shippingAddress: { recipientName: 'Sample Customer', phone: '021 000 0000', line1: '12 Example Street', city: 'Auckland', postcode: '0000', country: 'NZ' },
};
const checkout: FollowupCheckout = {
  checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_live_original', expiresAt: now + 3_600_000,
  currency: 'nzd', totalMinor: 6900, items: [{ name: 'Wiper blades', quantity: 1, lineTotalMinor: 6900, imageUrl: null }],
};
const saved: SavedCheckout = { order, checkout };

test('saved checkout restores its original order and details without requiring the original browser identity', async () => {
  const run = makeReadSavedCheckout({
    repository: { async find(hash, at) { assert.equal(hash, savedCheckoutTokenHash(token)); assert.equal(at, now); return order; } },
    tokenHash: savedCheckoutTokenHash, now: () => now,
    async readCheckout(candidate) { assert.equal(candidate.orderId, order.orderId); assert.equal(candidate.sessionId, order.sessionId); return checkout; },
  });
  assert.deepEqual(await run(token), { ok: true, value: saved });
  const summary = savedCheckoutSummary(saved);
  assert.deepEqual(summary.shippingAddress, order.shippingAddress);
  assert.equal(summary.email, order.email);
  assert.ok(!('sessionId' in summary));
  assert.ok(!('checkoutUrl' in summary));
});

test('expired or unknown tokens never trigger a payment lookup', async () => {
  const run = makeReadSavedCheckout({
    repository: { find: async () => null }, tokenHash: savedCheckoutTokenHash, now: () => now,
    async readCheckout() { throw new Error('Unknown links must not query Stripe'); },
  });
  assert.deepEqual(await run(token), { ok: true, value: null });
});

test('paid checkouts, expiring payment sessions and failures cannot expose a usable payment link', async () => {
  for (const payment of [null, { ...checkout, expiresAt: now + 59_000 }]) {
    const run = makeReadSavedCheckout({ repository: { find: async () => order }, tokenHash: savedCheckoutTokenHash,
      now: () => now, readCheckout: async () => payment });
    assert.deepEqual(await run(token), { ok: true, value: null });
  }
  const run = makeReadSavedCheckout({ repository: { async find() { throw new Error('Private database error'); } },
    tokenHash: savedCheckoutTokenHash, now: () => now, readCheckout: async () => checkout });
  assert.deepEqual(await run(token), { ok: false, error: 'SAVED_CHECKOUT_UNAVAILABLE' });
});

test('email entry exchanges the opaque token for a scoped HttpOnly cookie and removes it from the page URL', async () => {
  const handler = makeSavedCheckoutEntry(true);
  const response = await handler(new Request(`https://nexautoparts.co.nz/checkout/return?token=${token}`));
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), 'https://nexautoparts.co.nz/checkout/saved');
  const cookie = response.headers.get('set-cookie') ?? '';
  assert.match(cookie, /Path=\/checkout\/saved; Max-Age=86400; HttpOnly; SameSite=Lax; Secure/);
  assert.equal(savedCheckoutToken(cookie), token);
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal((await handler(new Request('https://example.com/checkout/return?token=order-123'))).status, 400);
  assert.equal((await handler(new Request(`https://example.com/checkout/return?token=${token}&order=other`))).status, 400);
  assert.equal(savedCheckoutToken(`${savedCheckoutCookie}=tampered`), null);
});

function payRequest(body = `order=${order.orderId}&revision=0`, origin = 'https://nexautoparts.co.nz', cookie = token) {
  return new Request('https://nexautoparts.co.nz/checkout/saved/pay', { method: 'POST', body,
    headers: { origin, 'content-type': 'application/x-www-form-urlencoded', cookie: `${savedCheckoutCookie}=${cookie}` } });
}

test('only a same-origin explicit payment confirmation returns the original Stripe URL', async () => {
  const tokens: string[] = [];
  const handler = makeSavedCheckoutPay(async value => { tokens.push(value); return { ok: true, value: saved }; });
  const response = await handler(payRequest());
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), checkout.checkoutUrl);
  assert.deepEqual(tokens, [token]);
  assert.equal((await handler(payRequest(undefined, 'https://attacker.invalid'))).status, 403);
  assert.equal((await handler(payRequest(undefined, ''))).status, 403);
  assert.equal((await handler(payRequest(undefined, undefined, 'tampered'))).status, 400);
  assert.equal((await handler(payRequest(`order=${order.orderId}&redirect=https://attacker.invalid`))).status, 400);
  assert.equal((await handler(payRequest('x'.repeat(1100)))).status, 400);
});

test('a different order in another tab cannot redirect the previously displayed order to payment', async () => {
  const handler = makeSavedCheckoutPay(async () => ({ ok: true, value: saved }));
  const response = await handler(payRequest('order=00000000-0000-4000-8000-000000000099&revision=0'));
  assert.equal(response.status, 409);
  assert.equal(response.headers.get('location'), null);
  for (const read of [
    makeSavedCheckoutPay(async () => ({ ok: true, value: null })),
    makeSavedCheckoutPay(async () => ({ ok: false, error: 'SAVED_CHECKOUT_UNAVAILABLE' })),
  ]) {
    const unavailable = await read(payRequest());
    assert.equal(unavailable.headers.get('location'), 'https://nexautoparts.co.nz/checkout/saved');
  }
});

test('link creation stores only a hash, uses the NexAuto host and binds the exact order and reminder stage', async () => {
  const requests: { url: string; body: Record<string, unknown> }[] = [];
  const db = createClient('https://database.example.invalid', 'synthetic', { global: {
    async fetch(input, init) {
      requests.push({ url: String(input), body: JSON.parse(String(init?.body)) });
      return Response.json({ order_id: order.orderId });
    },
  } });
  const url = new URL(await createSavedCheckoutLink(db, 'https://nexautoparts.co.nz', order, checkout.expiresAt));
  const raw = url.searchParams.get('token') ?? '';
  assert.match(raw, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(url.origin, 'https://nexautoparts.co.nz');
  assert.equal(url.pathname, '/checkout/return');
  assert.equal(requests[0]?.body.checkout_link_hash, savedCheckoutTokenHash(raw));
  assert.ok(!JSON.stringify(requests).includes(raw));
  assert.match(requests[0]?.url ?? '', /reminder_stage=eq.30m/);
  assert.match(requests[0]?.url ?? '', /sent_at=is.null/);
});

test('repository requests the protected hash lookup and validates restored delivery details', async () => {
  const requests: string[] = [];
  const bodies: unknown[] = [];
  let hasLink = true;
  const db = createClient('https://database.example.invalid', 'synthetic', { global: {
    async fetch(input, init) {
      const url = String(input); requests.push(url);
      bodies.push(JSON.parse(String(init?.body)));
      return Response.json(hasLink ? { order_id: order.orderId, email: order.email, reminder_stage: order.stage,
        session_id: order.sessionId, shipping_address: order.shippingAddress, delivery_revision: 0 } : null);
    },
  } });
  const repository = makeSavedCheckoutRepository(() => db, value => {
    assert.deepEqual(value, order.shippingAddress); return order.shippingAddress;
  });
  assert.deepEqual(await repository.find(savedCheckoutTokenHash(token), now), order);
  assert.match(requests[0] ?? '', /rpc\/saved_checkout_details/);
  assert.deepEqual(bodies[0], { target_hash: savedCheckoutTokenHash(token), target_time: new Date(now).toISOString() });
  hasLink = false;
  assert.equal(await repository.find(savedCheckoutTokenHash(token), now), null);
});
