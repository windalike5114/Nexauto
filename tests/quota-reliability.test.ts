import test from 'node:test';
import assert from 'node:assert/strict';
import {QuotaStorageError, type QuotaInput} from '@/src/domain/quota';
import {makeConsumeQuota} from '@/src/application/quota';
import {makeDatabaseQuotaStore, trustedQuotaNetwork} from '@/src/infrastructure/quota';
import {fixtureGuard} from './helpers/quota-fixture';

const input: QuotaInput = {networkHash: 'network', sessionHash: 'session', vehicleHash: null, requestClass: 'api'};
const config = () => ({url: 'https://database.invalid', secret: 'synthetic-secret'});
const decision = {allowed: true, reason: null, retry_after: 0, request_limit: 90, remaining: 89,
  reset_after: 60, vehicle_limit: 24, vehicle_remaining: 24, daily_vehicle_limit: 80, daily_vehicle_remaining: 80};

test('quota transport retries only confirmed lock rollback and never ambiguous committed requests', async () => {
  let attempts = 0, pauses = 0;
  const store = makeDatabaseQuotaStore({configuration: config, pause: async () => {pauses++;}, transport: async () => {
    attempts++; return attempts === 1 ? Response.json({code: '55P03'}, {status: 500}) : Response.json(decision);
  }});
  assert.equal((await store.consume(input)).allowed, true);
  assert.equal(attempts, 2); assert.equal(pauses, 1);
  for (const code of ['57014', 'PGRST003', 'private-password']) {
    attempts = 0;
    const failing = makeDatabaseQuotaStore({configuration: config, transport: async () => {
      attempts++; return Response.json({code, message: 'private SQL password'}, {status: 500});
    }});
    await assert.rejects(failing.consume(input), QuotaStorageError);
    assert.equal(attempts, 1);
  }
  const busy = makeDatabaseQuotaStore({configuration: config, pause: async () => {},
    transport: async () => Response.json({code: '55P03'}, {status: 500})});
  const result = await makeConsumeQuota(busy)(input);
  assert.equal(result.ok, false); assert.equal(result.diagnostic?.attempts, 2);
  assert.equal(result.diagnostic?.reason, 'busy');
});

test('quota transport enforces the deadline, retains safe failure categories and no raw errors', async () => {
  const pending: typeof fetch = async (_url, init) => new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(Error('private body')), {once: true});
  });
  const timeout = await makeConsumeQuota(makeDatabaseQuotaStore({configuration: config, transport: pending, timeoutMs: 5}))(input);
  assert.equal(timeout.diagnostic?.reason, 'timeout'); assert.equal(timeout.diagnostic?.attempts, 1);
  const cases: Array<[typeof fetch, string]> = [
    [async () => {throw Error('private network');}, 'network'],
    [async () => Response.json({allowed: true}), 'invalid-response'],
    [async () => new Response('not-json', {status: 503}), 'http'],
  ];
  for (const [transport, reason] of cases) {
    const result = await makeConsumeQuota(makeDatabaseQuotaStore({configuration: config, transport}))(input);
    assert.equal(result.diagnostic?.reason, reason);
    assert.doesNotMatch(JSON.stringify(result), /private network|not-json|synthetic-secret/);
  }
  const missing = await makeConsumeQuota(makeDatabaseQuotaStore({configuration: () => ({})}))(input);
  assert.equal(missing.diagnostic?.reason, 'configuration');
});

test('only authenticated Cloudflare traffic can use the original visitor address', async () => {
  const secret = 'a'.repeat(64);
  const headers = {'x-forwarded-for': '203.0.113.9', 'cf-connecting-ip': '198.51.100.4'};
  const url = 'https://nexautoparts.co.nz/shop';
  const options = {secret, enforce: true, vercel: true};
  assert.equal(await trustedQuotaNetwork(new Request(url, {headers}), options), '203.0.113.9');
  const verified = {...headers, 'x-nexauto-origin-proof': secret};
  assert.equal(await trustedQuotaNetwork(new Request(url, {headers: verified}), options), '198.51.100.4');
  assert.equal(await trustedQuotaNetwork(new Request(url, {headers: {...verified, 'cf-connecting-ip': 'invalid'}}), options), '203.0.113.9');
  assert.equal(await trustedQuotaNetwork(new Request(url, {headers: verified}), {...options, enforce: false}), '203.0.113.9');
  const ipv6 = {...verified, 'cf-connecting-ip': '2001:db8::1'};
  assert.equal(await trustedQuotaNetwork(new Request(url, {headers: ipv6}), options), '2001:db8::1');
});

test('page faults retain a usable HTML retry screen while data APIs fail closed with JSON', async () => {
  const guard = fixtureGuard({consume: async () => {throw new QuotaStorageError({reason: 'timeout', attempts: 1, elapsedMs: 4500});}});
  const page = (await guard(new Request('https://nexautoparts.co.nz/shop'), {requestClass: 'page'})).response;
  assert(page); assert.equal(page.status, 503); assert.match(page.headers.get('content-type') ?? '', /text\/html/);
  const html = await page.text();
  assert(html.includes('Try again')); assert(html.includes('href="/cart"')); assert(html.includes('href="/"'));
  assert.doesNotMatch(html, /elapsedMs|4500|FITMENT_QUOTA_UNAVAILABLE|script/);
  assert.match(page.headers.get('cache-control') ?? '', /no-store/);
  const api = (await guard(new Request('https://nexautoparts.co.nz/api/vehicles/catalog'))).response;
  assert(api); assert.equal(api.status, 503);
  assert.equal((await api.json()).code, 'FITMENT_QUOTA_UNAVAILABLE');
});
