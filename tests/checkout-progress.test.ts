import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {activeCheckoutProgress, type CheckoutProgress, type CheckoutProgressRepository} from '../src/domain/checkout-progress';
import {makeCheckoutProgress, makeReadUnfinishedCheckouts} from '../src/application/checkout-progress';
import {makeCheckoutProgressRepository} from '../src/infrastructure/checkout-progress';
import {makeCheckoutProgressHandlers, progressInput, requestCheckoutProgress} from '../src/interface/checkout-progress';
import {requestCheckout, type CheckoutPayload} from '../src/interface/checkout';

const now = Date.parse('2026-12-13T10:00:00Z');
const input = {email: 'buyer@example.invalid', items: [{sku: 'SYNTHETIC', name: 'Synthetic item', qty: 1}], delivery: null, revision: 0};
const saved: CheckoutProgress = {...input, revision: 1, updatedAt: new Date(now).toISOString(),
  expiresAt: new Date(now + 86400000).toISOString(), orderId: null};
const address = {recipientName: 'Sample Buyer', phone: '0210000000', line1: '1 Example Road', city: 'Auckland', postcode: '1010', country: 'NZ'};
function repository(overrides: Partial<CheckoutProgressRepository> = {}): CheckoutProgressRepository {
  return {read: async () => saved, save: async () => saved, submitted: async () => {}, unfinished: async () => [saved], ...overrides};
}

test('checkout progress expires at the boundary and stops being resumable after payment handoff', () => {
  assert.equal(activeCheckoutProgress(null, now), null);
  assert.equal(activeCheckoutProgress(saved, now), saved);
  assert.equal(activeCheckoutProgress(saved, Date.parse(saved.expiresAt)), null);
  assert.equal(activeCheckoutProgress({...saved, orderId: 'existing-order'}, now), null);
});

test('contact persistence and recovery use server ownership; conflicts and infrastructure failures return Result', async () => {
  const calls: unknown[] = [];
  const actions = makeCheckoutProgress(repository({save: async (subject, value) => {calls.push([subject, value]); return saved;}}), () => now);
  assert.deepEqual(await actions.read('owner'), {ok: true, value: saved});
  assert.deepEqual(await actions.save('owner', input), {ok: true, value: saved});
  assert.deepEqual(calls, [['owner', input]]);
  assert.deepEqual(await actions.submitted('owner', 1, 'order'), {ok: true, value: undefined});
  assert.deepEqual(await makeCheckoutProgress(repository({save: async () => null}), () => now).save('owner', input), {ok: false, error: 'conflict'});
  assert.deepEqual(await makeCheckoutProgress(repository({read: async () => {throw Error('private');}}), () => now).read('owner'), {ok: false, error: 'unavailable'});
  assert.deepEqual(await makeCheckoutProgress(repository({read: async () => null}), () => now).read('owner'), {ok: true, value: null});
});

test('unfinished contact records require admin authorization before touching their repository', async () => {
  let reads = 0;
  const repo = repository({unfinished: async () => {reads++; return [saved];}});
  assert.deepEqual(await makeReadUnfinishedCheckouts(repo, async () => ({ok: false}))(), {ok: false, error: 'forbidden'});
  assert.equal(reads, 0);
  assert.deepEqual(await makeReadUnfinishedCheckouts(repo, async () => {throw Error('private');})(), {ok: false, error: 'unavailable'});
  assert.equal(reads, 0);
  assert.deepEqual(await makeReadUnfinishedCheckouts(repo, async () => ({ok: true}))(), {ok: true, value: [saved]});
  assert.equal(reads, 1);
});

test('progress validates contact-only and full NZ delivery without accepting injected ownership or prices', () => {
  assert.equal(progressInput.safeParse({...input, email: ' buyer@example.invalid '}).data?.email, input.email);
  const full = {...input, delivery: {billingAddress: address, shippingAddress: address, hasDifferentShippingAddress: false}};
  assert.equal(progressInput.safeParse(full).success, true);
  for (const bad of [{...input, subject: 'other'}, {...input, email: 'bad'}, {...input, revision: -1},
    {...input, items: []}, {...input, items: [{...input.items[0], price: 1}]},
    {...full, delivery: {...full.delivery, shippingAddress: {...address, postcode: 'bad'}}}]) {
    assert.equal(progressInput.safeParse(bad).success, false);
  }
});

const base = 'https://nexauto.example.invalid/api/checkout/progress';
function post(body: unknown = input, headers: Record<string, string> = {}) {
  return new Request(base, {method: 'POST', headers: {'Content-Type': 'application/json', ...headers}, body: JSON.stringify(body)});
}
function handlers(context = {subject: 'owner', cookie: null, allowed: true}) {
  return makeCheckoutProgressHandlers({identity: async () => context, ...makeCheckoutProgress(repository(), () => now)});
}

test('progress HTTP boundary bootstraps cookies and protects private data from cross-origin and malformed requests', async () => {
  const handler = handlers();
  for (const headers of [{origin: 'https://evil.invalid'}, {'sec-fetch-site': 'cross-site'}]) {
    assert.equal((await handler.GET(new Request(base, {headers}))).status, 403);
    assert.equal((await handler.POST(post(input, headers))).status, 403);
  }
  assert.equal((await handler.POST(post(input, {'Content-Type': 'text/plain'}))).status, 415);
  assert.equal((await handler.POST(new Request(base, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: '{'}))).status, 400);
  assert.equal((await handler.POST(post({}))).status, 400);
  assert.equal((await handler.POST(post({...input, email: 'x'.repeat(65536)}))).status, 413);
  for (const response of [await handler.GET(new Request(base)), await handler.POST(post())]) {
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.deepEqual(await response.json(), {progress: saved});
  }
  const bootstrap = makeCheckoutProgressHandlers({identity: async () => ({subject: null, cookie: 'fixture=1; HttpOnly', allowed: false}),
    ...makeCheckoutProgress(repository(), () => now)});
  const response = await bootstrap.GET(new Request(base));
  assert.match(response.headers.get('set-cookie') ?? '', /HttpOnly/);
  assert.deepEqual(await response.json(), {progress: null});
  assert.equal((await bootstrap.POST(post())).status, 428);
  assert.equal((await handlers({subject: 'owner', cookie: null, allowed: false}).POST(post())).status, 429);
});

test('HTTP progress errors are explicit, hide provider details, and do not report an unsaved contact as saved', async () => {
  const conflict = makeCheckoutProgressHandlers({identity: async () => ({subject: 'owner', cookie: null, allowed: true}),
    ...makeCheckoutProgress(repository({save: async () => null}), () => now)});
  assert.equal((await conflict.POST(post())).status, 409);
  const unavailable = makeCheckoutProgressHandlers({identity: async () => {throw Error('private database detail');},
    ...makeCheckoutProgress(repository(), () => now)});
  for (const response of [await unavailable.GET(new Request(base)), await unavailable.POST(post())]) {
    assert.equal(response.status, 503); assert.doesNotMatch(await response.text(), /private database/);
  }
  const down = makeCheckoutProgressHandlers({identity: async () => ({subject: 'owner', cookie: null, allowed: true}),
    ...makeCheckoutProgress(repository({read: async () => {throw Error();}}), () => now)});
  assert.equal((await down.GET(new Request(base))).status, 503);
});

test('browser saves only on explicit continue and rejects missing, invalid and failed server responses', async () => {
  const methods: string[] = [];
  const transport: typeof fetch = async (_url, init) => {
    methods.push(init?.method ?? 'GET');
    if (init?.method === 'POST') assert.deepEqual(JSON.parse(String(init.body)), input);
    return Response.json({progress: saved});
  };
  assert.deepEqual(await requestCheckoutProgress(undefined, transport), {ok: true, value: saved});
  assert.deepEqual(await requestCheckoutProgress(input, transport), {ok: true, value: saved});
  assert.deepEqual(methods, ['GET', 'POST']);
  assert.equal((await requestCheckoutProgress(undefined, async () => Response.json({progress: null}))).ok, true);
  for (const value of [{progress: null}, {progress: {...saved, email: 'bad'}}, {unrelated: true}]) {
    assert.equal((await requestCheckoutProgress(input, async () => Response.json(value))).ok, false);
  }
  assert.deepEqual(await requestCheckoutProgress(input, async () => Response.json({error: 'Refresh checkout'}, {status: 409})),
    {ok: false, error: {message: 'Refresh checkout'}});
  assert.equal((await requestCheckoutProgress(input, async () => {throw Error('private');})).ok, false);
});

test('repository filters subject and expiry, scopes linking to the submitted revision, and decodes private rows', async () => {
  const calls: {url: URL; body: unknown}[] = [];
  const row = {email: saved.email, items: saved.items, delivery: null, revision: 1,
    updated_at: saved.updatedAt, expires_at: saved.expiresAt, order_id: null};
  const db = createClient('https://db.example.invalid', 'fixture-key', {auth: {persistSession: false}, global: {fetch: async (url, init) => {
    const target = new URL(String(url)); calls.push({url: target, body: init?.body ? JSON.parse(String(init.body)) : null});
    if (init?.method === 'PATCH') return new Response(null, {status: 204});
    if (target.pathname.endsWith('save_checkout_progress')) return Response.json(row);
    return Response.json(target.searchParams.has('subject_hash') ? row : [row]);
  }}});
  const repo = makeCheckoutProgressRepository(() => db);
  assert.deepEqual(await repo.read('owner'), saved);
  assert.equal(calls[0]?.url.searchParams.get('subject_hash'), 'eq.owner');
  assert.equal(calls[0]?.url.searchParams.get('order_id'), 'is.null');
  assert.match(calls[0]?.url.searchParams.get('expires_at') ?? '', /^gt\./);
  assert.deepEqual(await repo.save('owner', input), saved);
  assert.deepEqual(calls[1]?.body, {p_subject: 'owner', p_revision: 0, p_email: input.email, p_items: input.items, p_delivery: null});
  await repo.submitted('owner', 3, 'order');
  assert.equal(calls[2]?.url.searchParams.get('subject_hash'), 'eq.owner');
  assert.equal(calls[2]?.url.searchParams.get('revision'), 'eq.3');
  assert.deepEqual(await repo.unfinished(), [saved]);
  assert.equal(calls[3]?.url.searchParams.get('limit'), '100');
});

test('payment handoff carries the saved revision without changing the frozen checkout identity or payload', async () => {
  const payload = {items: [], customer: {email: input.email}, shippingAddress: {...address, country: 'NZ'}, welcomeRewardApplied: false} satisfies CheckoutPayload;
  const hashes: string[] = [];
  for (const revision of [1, 2]) {
    const result = await requestCheckout(payload, hash => {hashes.push(hash); return 'same-checkout';}, async (_url, init) => {
      if (init?.method === 'GET') return Response.json({ready: true});
      assert.equal(new Headers(init?.headers).get('x-checkout-progress-revision'), String(revision));
      assert.deepEqual(JSON.parse(String(init?.body)), payload);
      return Response.json({url: 'https://checkout.example.invalid/synthetic'});
    }, revision);
    assert.equal(result.ok, true);
  }
  assert.equal(hashes[0], hashes[1]);
});

test('Addy delivery survives HTTP save, repository decoding, refresh and admin unfinished reads', async () => {
  const metadata = {id: '8415250', dpid: '1284329', linzId: '1219612', unit: '', floor: 'Floor 2',
    building: 'Genesis Building', ruralDelivery: '', isPostal: true, type: 'Urban'};
  const selected = {...address, source: 'addy', placeId: 'addy:8415250', addy: metadata,
    line1: '3 Osterley Way', line2: 'Floor 2, Genesis Building', suburb: 'Manukau', postcode: '2104'};
  const delivery = {billingAddress: selected, shippingAddress: selected, hasDifferentShippingAddress: false};
  const full = progressInput.parse({...input, delivery});
  const row = {email: saved.email, items: saved.items, delivery: full.delivery, revision: 2,
    updated_at: saved.updatedAt, expires_at: saved.expiresAt, order_id: null};
  const db = createClient('https://db.example.invalid', 'fixture-key', {auth: {persistSession: false}, global: {fetch: async (url, init) => {
    const target = new URL(String(url));
    if (init?.method === 'POST') assert.deepEqual(JSON.parse(String(init.body)).p_delivery, delivery);
    return Response.json(target.pathname.endsWith('save_checkout_progress') || target.searchParams.has('subject_hash') ? row : [row]);
  }}});
  const repo = makeCheckoutProgressRepository(() => db);
  const handler = makeCheckoutProgressHandlers({identity: async () => ({subject: 'owner', cookie: null, allowed: true}),
    ...makeCheckoutProgress(repo, () => now)});
  const response = await handler.POST(post(full));
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).progress.delivery.shippingAddress.addy, metadata);
  const restored = await handler.GET(new Request(base));
  assert.equal(restored.status, 200);
  assert.deepEqual((await restored.json()).progress.delivery, delivery);
  assert.deepEqual((await repo.unfinished())[0]?.delivery, delivery);
});
