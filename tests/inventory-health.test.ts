import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { inventoryHealthIssues } from '../src/domain/inventory';
import { makeInventoryHealthReader } from '../src/application/inventory';
import { makeInventoryHealthHandler } from '../src/interface/inventory';
import { makeInventoryHealthRepository } from '../src/infrastructure/inventory';
import { opsAuthorization } from '../src/infrastructure/ops';
import { siteOriginPolicy } from '../src/domain/quota';
import { makeInventoryMonitor } from '../src/application/inventory';
import { makeInventoryMonitorRepository } from '../src/infrastructure/inventory';
import { makeInventoryMonitorHandler, inventoryMonitorMessage } from '../src/interface/inventory';
import type { InventoryMonitorPorts, InventoryMonitorReport } from '../src/domain/inventory';

function monitorFixture(overrides: Partial<InventoryMonitorPorts> = {}) {
  const sent: string[] = [], finished: string[] = [];
  const ports: InventoryMonitorPorts = {
    now: () => Date.parse('2026-10-29T08:00:00Z'), snapshot: async () => ({ overdueHolds: 0, unresolvedReviews: 0 }),
    claim: async () => null, finish: async key => { finished.push(key); },
    send: async key => { sent.push(key); return 'synthetic-provider'; }, ...overrides,
  };
  return { run: makeInventoryMonitor(ports), sent, finished };
}

test('minute inventory monitoring keeps healthy ticks silent and notifies only durable claims', async () => {
  const healthy = monitorFixture();
  assert.deepEqual(await healthy.run(), { ok: true, value: 'healthy' });
  assert.equal(healthy.sent.length, 0);
  const duplicate = monitorFixture({ snapshot: async () => ({ overdueHolds: 1, unresolvedReviews: 0 }) });
  assert.deepEqual(await duplicate.run(), { ok: true, value: 'unchanged' });
  assert.equal(duplicate.sent.length, 0);
  let claimed: InventoryMonitorReport | undefined;
  const alert = monitorFixture({ snapshot: async () => ({ overdueHolds: 1, unresolvedReviews: 2 }), claim: async report => {
    claimed = report; return { key: 'key', token: 'token', report };
  } });
  assert.deepEqual(await alert.run(), { ok: true, value: 'notified' });
  assert.equal(claimed?.kind, 'alert');
  assert.deepEqual(alert.sent, ['key']);
  assert.deepEqual(alert.finished, ['key']);
});

test('minute inventory monitoring uses the persisted recovery report and never acknowledges failed delivery', async () => {
  const recovered: InventoryMonitorReport = { kind: 'recovered', checkedAt: '2026-10-29T08:00:00Z', snapshot: { overdueHolds: 0, unresolvedReviews: 0 } };
  const recovery = monitorFixture({ claim: async () => ({ key: 'fixed', token: 'lease', report: recovered }), send: async (key, report) => {
    assert.equal(key, 'fixed'); assert.deepEqual(report, recovered); return 'provider';
  } });
  assert.equal((await recovery.run()).ok, true);
  assert.match(inventoryMonitorMessage(recovered).subject, /已恢复/);
  const failed = monitorFixture({ claim: async report => ({ key: 'fixed', token: 'lease', report }), send: async () => { throw Error('private'); } });
  assert.deepEqual(await failed.run(), { ok: false, error: { code: 'INVENTORY_MONITOR_UNAVAILABLE' } });
  assert.equal(failed.finished.length, 0);
  const acknowledgement = monitorFixture({ claim: async report => ({ key: 'fixed', token: 'lease', report }), finish: async () => { throw Error('private'); } });
  assert.equal((await acknowledgement.run()).ok, false);
});

test('minute inventory monitoring reports health-read failure and keeps storage failure private', async () => {
  const failedRead = monitorFixture({ snapshot: async () => { throw Error('private'); }, claim: async report => {
    assert.equal(report.kind, 'unavailable'); assert.equal(report.snapshot, null); return { key: 'key', token: 'token', report };
  } });
  assert.equal((await failedRead.run()).ok, true);
  const failedClaim = monitorFixture({ claim: async () => { throw Error('private'); } });
  assert.deepEqual(await failedClaim.run(), { ok: false, error: { code: 'INVENTORY_MONITOR_UNAVAILABLE' } });
  assert.match(inventoryMonitorMessage({ kind: 'unavailable', checkedAt: '2026-10-29T08:00:00Z', snapshot: null }).text, /不可读取/);
});

test('minute inventory monitor HTTP boundary authenticates first, bounds input and does not expose errors', async () => {
  let calls = 0;
  const run = async () => { calls++; return { ok: true, value: 'healthy' } satisfies Awaited<ReturnType<ReturnType<typeof makeInventoryMonitor>>>; };
  const url = 'https://candidate.test/api/internal/inventory/monitor';
  assert.equal((await makeInventoryMonitorHandler({ authorize: () => 401, run })(new Request(url + '?invalid=1'))).status, 401);
  const handler = makeInventoryMonitorHandler({ authorize: () => 200, run });
  assert.equal((await handler(new Request(url + '?invalid=1'))).status, 400);
  assert.equal((await handler(new Request(url, { method: 'POST' }))).status, 400);
  assert.equal(calls, 0);
  const response = await handler(new Request(url));
  assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'private, no-store');
  for (const bad of [async () => ({ ok: false, error: { code: 'INVENTORY_MONITOR_UNAVAILABLE' } } satisfies Awaited<ReturnType<typeof run>> | {ok:false;error:{code:'INVENTORY_MONITOR_UNAVAILABLE'}}), async () => { throw Error('private'); }]) {
    const failure = await makeInventoryMonitorHandler({ authorize: () => 200, run: bad })(new Request(url));
    assert.equal(failure.status, 503); assert.doesNotMatch(await failure.text(), /private/);
  }
  assert.equal(siteOriginPolicy({ hostname: 'candidate.vercel.app', production: true, pathname: '/api/internal/inventory/monitor', method: 'GET' }), 'authenticated-callback');
});

test('inventory notification repository validates SDK data, preserves report identity and rejects false acknowledgements', async () => {
  const key = '11111111-1111-4111-8111-111111111111';
  const report: InventoryMonitorReport = { kind: 'alert', checkedAt: '2026-10-29T08:00:00Z', snapshot: { overdueHolds: 1, unresolvedReviews: 0 } };
  let body: unknown = { key, token: key, report };
  const client = createClient('https://synthetic.supabase.co', 'synthetic', { auth: { persistSession: false }, global: { fetch: async () => Response.json(body) } });
  const repository = makeInventoryMonitorRepository(() => client);
  assert.deepEqual(await repository.claim(report), body);
  body = null; assert.equal(await repository.claim(report), null);
  body = {}; await assert.rejects(repository.claim(report));
  body = false; await assert.rejects(repository.finish(key, key, 'provider'));
  body = true; await repository.finish(key, key, 'provider');
  const broken = createClient('https://synthetic.supabase.co', 'synthetic', { auth: { persistSession: false }, global: { fetch: async () => Response.json({ message: 'private' }, { status: 400 }) } });
  await assert.rejects(makeInventoryMonitorRepository(() => broken).claim(report), /Inventory monitor storage unavailable/);
});

test('inventory health distinguishes release backlog and manual-payment review from healthy stock', async () => {
  assert.deepEqual(inventoryHealthIssues({ overdueHolds: 0, unresolvedReviews: 0 }), []);
  assert.deepEqual(inventoryHealthIssues({ overdueHolds: 1, unresolvedReviews: 1 }), ['expiry-backlog', 'payment-review']);
  for (const snapshot of [{ overdueHolds: 0, unresolvedReviews: 1 }, { overdueHolds: 1, unresolvedReviews: 0 }]) {
    const result = await makeInventoryHealthReader({ snapshot: async () => snapshot })();
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.value.issues.length, 1);
  }
  assert.deepEqual(await makeInventoryHealthReader({ snapshot: async () => { throw Error('private credentials'); } })(),
    { ok: false, error: { code: 'INVENTORY_HEALTH_UNAVAILABLE' } });
});

test('inventory probe authenticates before work and exposes only bounded counts with private responses', async () => {
  let calls = 0;
  const secret = 'synthetic-maintenance-key-000000000000';
  const run = makeInventoryHealthReader({ snapshot: async () => { calls++; return { overdueHolds: 0, unresolvedReviews: 0 }; } });
  const handler = makeInventoryHealthHandler({ authorize: header => opsAuthorization(header, [secret]), run });
  const url = 'https://candidate.example.invalid/api/internal/inventory/health';
  const headers = { authorization: `Bearer ${secret}` };
  assert.equal((await handler(new Request(url + '?limit=999'))).status, 401);
  assert.equal(calls, 0);
  for (const request of [new Request(url + '?limit=999', { headers }), new Request(url, { method: 'POST', headers })]) {
    assert.equal((await handler(request)).status, 400);
  }
  assert.equal(calls, 0);
  const response = await handler(new Request(url, { headers }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(await response.json(), { healthy: true, overdueHolds: 0, unresolvedReviews: 0, issues: [] });
});

test('inventory monitor signals operational problems and storage failure to external monitors', async () => {
  for (const snapshot of [{ overdueHolds: 2, unresolvedReviews: 0 }, { overdueHolds: 0, unresolvedReviews: 1001 }]) {
    const run = makeInventoryHealthReader({ snapshot: async () => snapshot });
    const response = await makeInventoryHealthHandler({ authorize: () => 200, run })(new Request('https://candidate.test/'));
    assert.equal(response.status, 503);
    assert.equal((await response.json()).healthy, false);
  }
  for (const run of [makeInventoryHealthReader({ snapshot: async () => { throw Error('private'); } }), async () => { throw Error('private'); }]) {
    const response = await makeInventoryHealthHandler({ authorize: () => 200, run })(new Request('https://candidate.test/'));
    assert.equal(response.status, 503);
    assert.doesNotMatch(await response.text(), /private/);
  }
});

test('inventory health validates real SDK RPC replies and hides provider errors', async () => {
  let body: unknown = { overdueHolds: 1, unresolvedReviews: 0 };
  const client = createClient('https://synthetic.supabase.co', 'synthetic', { auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async input => { assert.equal(new URL(String(input)).pathname, '/rest/v1/rpc/inventory_health_snapshot'); return Response.json(body); } } });
  const repository = makeInventoryHealthRepository(() => client);
  assert.deepEqual(await repository.snapshot(), body);
  for (const invalid of [{ overdueHolds: -1, unresolvedReviews: 0 }, { overdueHolds: 0, unresolvedReviews: 1002 }, {}]) {
    body = invalid;
    await assert.rejects(repository.snapshot());
  }
  const broken = createClient('https://synthetic.supabase.co', 'synthetic', { auth: { persistSession: false },
    global: { fetch: async () => Response.json({ message: 'private password' }, { status: 400 }) } });
  await assert.rejects(makeInventoryHealthRepository(() => broken).snapshot(), /Inventory health storage unavailable/);
});

test('inventory maintenance machine-origin exemptions are exact GET endpoints and retain bearer authentication', () => {
  const base = { hostname: 'candidate.vercel.app', production: true, method: 'GET' };
  for (const pathname of ['/api/internal/inventory/expire', '/api/internal/inventory/health']) {
    assert.equal(siteOriginPolicy({ ...base, pathname }), 'authenticated-callback');
    assert.equal(siteOriginPolicy({ ...base, pathname, method: 'POST' }), 'deny');
    assert.equal(siteOriginPolicy({ ...base, pathname: pathname + '/extra' }), 'canonical-redirect');
  }
});
