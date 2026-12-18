import assert from 'node:assert/strict';
import test from 'node:test';
import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';
import { makeCheckoutFollowup, makeCheckoutFollowupInspection } from '@/src/application/checkout-followup';
import type { FollowupCandidate, FollowupCheckout, FollowupDelivery, FollowupRepository } from '@/src/domain/checkout-followup';
import { followupMessage, makeUnsubscribeHandler } from '@/src/interface/checkout-followup';
import { isLiveUnpaidCheckout, makeFollowupRepository, readFollowupCheckout } from '@/src/infrastructure/checkout-followup';

const candidate: FollowupCandidate = { orderId: 'order', sessionId: 'cs_live_example', stage: '30m' };
const claim = { email: 'customer@example.com', unsubscribeToken: 'a35176ad-fda1-4c1a-9a51-f7f19a2357ce' };
const returnUrl = 'https://example.com/checkout/return?token=' + 'a'.repeat(43);
const checkout: FollowupCheckout = {
  checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_live_example', expiresAt: Date.now() + 3_600_000,
  items: [{ name: 'Front wiper blades', quantity: 2, lineTotalMinor: 6900, imageUrl: 'https://example.com/wipers.png' }],
  totalMinor: 7700, currency: 'nzd',
};
const config = { siteUrl: 'https://example.com', logo: 'https://example.com/logo.png', support: 'support@example.com',
  orders: 'orders@example.com', orderSender: 'NexAutoParts <orders@example.com>', websiteSender: '', noReplySender: '' };

function worker(options: {
  readCheckout?: () => Promise<FollowupCheckout | null>;
  isUnpaid?: () => Promise<boolean>;
  claim?: FollowupRepository['claim'];
  candidates?: FollowupRepository['candidates'];
  send?: (delivery: FollowupDelivery) => Promise<void>;
} = {}) {
  const calls: string[] = [];
  const delivered: FollowupDelivery[] = [];
  const run = makeCheckoutFollowup({
    repository: {
      candidates: options.candidates ?? (async () => [candidate]),
      async claim(orderId, stage) {
        calls.push('claim');
        assert.equal(orderId, candidate.orderId);
        assert.equal(stage, candidate.stage);
        return options.claim ? options.claim(orderId, stage) : claim;
      },
      async markSent(orderId, stage) {
        calls.push('mark');
        assert.equal(orderId, candidate.orderId);
        assert.equal(stage, candidate.stage);
      },
    },
    async readCheckout() { calls.push('checkout'); return options.readCheckout ? options.readCheckout() : checkout; },
    async createReturnLink() { calls.push('link'); return returnUrl; },
    async isUnpaid() { calls.push('stripe'); return options.isUnpaid ? options.isUnpaid() : true; },
    async send(delivery) { calls.push('send'); delivered.push(delivery); await options.send?.(delivery); },
  });
  return { run, calls, delivered };
}

test('inspection reads payment eligibility without claiming, sending or provisioning discounts', async () => {
  const forbidden = async () => { throw new Error('Inspection must not write delivery state'); };
  const run = makeCheckoutFollowupInspection({
    repository: { candidates: async () => [candidate], claim: forbidden, markSent: forbidden },
    isUnpaid: async () => true,
  });
  assert.deepEqual(await run(), { ok: true, value: { candidates: 1, eligible: 1, failed: 0 } });
});

test('follow-up reads checkout, claims its stage, rechecks payment and delivers once', async () => {
  let claimed = false;
  const { run, calls, delivered } = worker({ async claim() { if (claimed) return null; claimed = true; return claim; } });
  assert.deepEqual(await run(), { ok: true, value: { sent: 1, skipped: 0, failed: 0 } });
  assert.deepEqual(await run(), { ok: true, value: { sent: 0, skipped: 1, failed: 0 } });
  assert.deepEqual(calls, ['checkout', 'claim', 'link', 'stripe', 'send', 'mark', 'checkout', 'claim']);
  assert.equal(delivered[0]?.returnUrl, returnUrl);
  assert.equal(delivered[0]?.totalMinor, checkout.totalMinor);
  assert.ok(!('checkoutUrl' in (delivered[0] ?? {})));
});

test('follow-up skips paid checkouts, stale links and previously claimed stages', async () => {
  const paid = worker({ readCheckout: async () => null });
  assert.deepEqual(await paid.run(), { ok: true, value: { sent: 0, skipped: 1, failed: 0 } });
  assert.deepEqual(paid.calls, ['checkout']);
  const replaced = worker({ claim: async () => null });
  assert.deepEqual(await replaced.run(), { ok: true, value: { sent: 0, skipped: 1, failed: 0 } });
  assert.deepEqual(replaced.calls, ['checkout', 'claim']);
  const expired = worker({ readCheckout: async () => ({ ...checkout, expiresAt: Date.now() + 59_000 }) });
  assert.deepEqual(await expired.run(), { ok: true, value: { sent: 0, skipped: 1, failed: 0 } });
  assert.deepEqual(expired.calls, ['checkout']);
});

test('payment after claim suppresses delivery, and failures never trigger an automatic resend', async () => {
  const paid = worker({ isUnpaid: async () => false });
  assert.deepEqual(await paid.run(), { ok: true, value: { sent: 0, skipped: 1, failed: 0 } });
  assert.deepEqual(paid.calls, ['checkout', 'claim', 'link', 'stripe']);
  const read = worker({ async readCheckout() { throw new Error('Stripe unavailable'); } });
  assert.deepEqual(await read.run(), { ok: true, value: { sent: 0, skipped: 0, failed: 1 } });
  const recheck = worker({ async isUnpaid() { throw new Error('Stripe unavailable'); } });
  assert.deepEqual(await recheck.run(), { ok: true, value: { sent: 0, skipped: 0, failed: 1 } });
  const send = worker({ async send() { throw new Error('Delivery result unavailable'); } });
  assert.deepEqual(await send.run(), { ok: true, value: { sent: 0, skipped: 0, failed: 1 } });
  assert.deepEqual(send.calls, ['checkout', 'claim', 'link', 'stripe', 'send']);
});

test('empty polls stop after the candidate query, and query failures return a safe Result', async () => {
  const empty = worker({ candidates: async () => [] });
  assert.deepEqual(await empty.run(), { ok: true, value: { sent: 0, skipped: 0, failed: 0 } });
  assert.deepEqual(empty.calls, []);
  const failed = worker({ async candidates() { throw new Error('Database unavailable'); } });
  assert.deepEqual(await failed.run(), { ok: false, error: { code: 'FOLLOWUP_UNAVAILABLE' } });
});

test('email gently names the saved item, shows totals and links directly to the original checkout', () => {
  const message = followupMessage({ ...checkout, ...claim, returnUrl, orderId: candidate.orderId, stage: candidate.stage }, config);
  assert.equal(message.subject, "We've saved your order to save you time: Front wiper blades");
  assert.equal(message.replyTo, config.support);
  assert.equal(message.idempotencyKey, 'checkout-followup/order/30m');
  assert.match(message.text, /2 × Front wiper blades — NZD\s*69\.00/);
  assert.match(message.text, /Total NZD\s*77\.00/);
  assert.ok(message.html.includes(returnUrl));
  assert.doesNotMatch(message.html + message.text, /checkout.stripe.com/);
  assert.match(message.html, /wipers\.png/);
  assert.match(message.html, />Return to checkout<\/a>/);
  assert.match(message.text, /already completed your payment/);
  assert.doesNotMatch(message.subject + message.text + message.html, /coupon|promo|thank-you|discount|use code|secure this deal|urgent|\/shop/i);
});

test('hour reminder stays gentle and uses a separate key; missing images and HTML characters render safely', () => {
  const details: FollowupCheckout = { ...checkout,
    items: [{ name: '<script> & part', quantity: 1, lineTotalMinor: 500, imageUrl: null }] };
  const message = followupMessage({ ...details, ...claim, returnUrl, orderId: candidate.orderId, stage: '1h' }, config);
  assert.equal(message.subject, "We've kept your checkout handy: <script> & part");
  assert.equal(message.idempotencyKey, 'checkout-followup/order/1h');
  assert.match(message.html, /&lt;script&gt; &amp; part/);
  assert.doesNotMatch(message.html, /<script>|src="null"|wipers\.png/);
  assert.match(message.html, /colspan="2"/);
});

test('unsubscribe links require a confirmed POST and retain invalid-token protection', async () => {
  const message = followupMessage({ ...checkout, ...claim, returnUrl, orderId: candidate.orderId, stage: candidate.stage }, config);
  const url = `https://example.com/email/unsubscribe?token=${claim.unsubscribeToken}`;
  assert.ok(message.html.includes(url));
  assert.match(message.text, /\nUnsubscribe: /);
  const suppressed: string[] = [];
  const handler = makeUnsubscribeHandler(async token => { suppressed.push(token); });
  assert.match(await (await handler(new Request(url))).text(), /Unsubscribe<\/button>/);
  assert.deepEqual(suppressed, []);
  assert.equal((await handler(new Request(url, { method: 'POST' }))).status, 200);
  assert.deepEqual(suppressed, [claim.unsubscribeToken]);
  assert.equal((await handler(new Request('https://example.com/email/unsubscribe', { method: 'POST' }))).status, 400);
});

const session = { livemode: true, status: 'open', payment_status: 'unpaid', mode: 'payment',
  payment_intent: null, metadata: { order_id: candidate.orderId }, url: checkout.checkoutUrl,
  expires_at: Math.floor(checkout.expiresAt / 1000), currency: 'nzd', amount_total: checkout.totalMinor };
const line = { description: 'Front wiper blades', quantity: 2, amount_total: 6900,
  price: { product: { images: ['https://example.com/wipers.png'] } } };

function paymentGateway(patch: Record<string, unknown> = {}, lines: Record<string, unknown> = { data: [line], has_more: false }) {
  const requests: string[] = [];
  const stripe = new Stripe('sk_test_synthetic', {
    httpClient: Stripe.createFetchHttpClient(async input => {
      const url = String(input);
      requests.push(url);
      return Response.json(url.includes('/line_items') ? lines : { ...session, ...patch });
    }),
  });
  return { stripe, requests };
}

test('Stripe permits open unpaid live checkouts and rejects paid, expired or unsafe payment states', async () => {
  const cases: [Record<string, unknown>, boolean][] = [
    [{}, true], [{ status: 'expired' }, false], [{ status: 'complete' }, false],
    [{ payment_status: 'paid' }, false], [{ payment_status: 'no_payment_required' }, false],
    [{ payment_intent: 'pi_processing' }, false], [{ livemode: false }, false],
    [{ mode: 'subscription' }, false], [{ metadata: {} }, false], [{ metadata: { order_id: 'other' } }, false],
  ];
  for (const [patch, expected] of cases) {
    assert.equal(await isLiveUnpaidCheckout(paymentGateway(patch).stripe, candidate), expected);
  }
});

test('payment details contain frozen line totals and product images without discount API calls', async () => {
  const { stripe, requests } = paymentGateway();
  const details = await readFollowupCheckout(stripe, candidate);
  assert.deepEqual(details, { ...checkout, expiresAt: session.expires_at * 1000 });
  assert.equal(requests.length, 2);
  assert.match(requests[1] ?? '', /line_items\?limit=100/);
  assert.doesNotMatch(requests.join(' '), /coupon|promotion_code/);
  const unavailable = paymentGateway({ status: 'complete' });
  assert.equal(await readFollowupCheckout(unavailable.stripe, candidate), null);
  assert.equal(unavailable.requests.length, 1);
  assert.equal(await readFollowupCheckout(paymentGateway({ url: null }).stripe, candidate), null);
});

test('payment details reject incomplete item lists, unsafe links and incorrect currency', async () => {
  await assert.rejects(readFollowupCheckout(paymentGateway({}, { data: [line], has_more: true }).stripe, candidate));
  await assert.rejects(readFollowupCheckout(paymentGateway({}, { data: [], has_more: false }).stripe, candidate));
  await assert.rejects(readFollowupCheckout(paymentGateway({ url: 'javascript:alert(1)' }).stripe, candidate));
  await assert.rejects(readFollowupCheckout(paymentGateway({ currency: 'usd' }).stripe, candidate));
  const missingImage = { ...line, price: { product: { images: ['javascript:alert(1)'] } } };
  const details = await readFollowupCheckout(paymentGateway({}, { data: [missingImage], has_more: false }).stripe, candidate);
  assert.equal(details?.items[0]?.imageUrl, null);
});

test('repository validates stage and scopes both claim and sent status to that stage', async () => {
  const orderId = '6d5898d0-08d0-4a6d-a94d-1ac53083c827';
  const requests: { url: string; body: unknown }[] = [];
  const db = createClient('https://database.example.invalid', 'synthetic', { global: {
    async fetch(input, init) {
      const url = String(input);
      requests.push({ url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : null });
      if (url.includes('checkout_followup_candidates')) {
        return Response.json([{ order_id: orderId, session_id: candidate.sessionId, reminder_stage: '1h' }]);
      }
      if (url.includes('claim_checkout_followup')) return Response.json({ email: claim.email, unsubscribe_token: claim.unsubscribeToken });
      return new Response(null, { status: 204 });
    },
  } });
  const repository = makeFollowupRepository(() => db);
  assert.deepEqual(await repository.candidates(), [{ ...candidate, orderId, stage: '1h' }]);
  assert.deepEqual(await repository.claim(orderId, '1h'), claim);
  await repository.markSent(orderId, '1h');
  assert.deepEqual(requests[1]?.body, { target_order: orderId, target_stage: '1h' });
  assert.match(requests[2]?.url ?? '', /reminder_stage=eq.1h/);
  assert.match(requests[2]?.url ?? '', new RegExp(`order_id=eq.${orderId}`));
});
