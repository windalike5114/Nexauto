import test from 'node:test';
import assert from 'node:assert/strict';
import { healthIssues, type OpsPorts, type OpsReport } from '../src/domain/ops';
import { resultValue } from '../src/interface/result';
import { makeOpsMonitor } from '../src/application/ops';
import { makeOpsGet } from '../src/interface/ops';
import { opsAuthorization, opsMessage } from '../src/infrastructure/ops';
import { siteOriginPolicy } from '../src/domain/quota';
const healthy = { staleQuota: 1000, stuckWebhooks: 0, stuckEmails: 0, waitingLocks: 0 };
function fixture(overrides: Partial<OpsPorts> = {}) {
  const sent: { key: string; report: OpsReport }[] = [], finished: string[] = [];
  const ports: OpsPorts = { now: () => Date.parse('2026-10-28T07:00:00Z'), snapshot: async () => healthy,
    probe: async () => 200, claim: async (_key, report) => ({ token: 'lease', report }),
    finish: async key => { finished.push(key); }, send: async (key, report) => { sent.push({ key, report }); return 'provider'; }, ...overrides };
  return { ports, sent, finished, run: async(test:boolean)=>resultValue(await makeOpsMonitor(ports)(test)) };
}
test('ops: thresholds detect all failure categories without flagging the healthy boundary', () => {
  assert.deepEqual(healthIssues(healthy, 200, 200), []);
  assert.deepEqual(healthIssues(null, 0, 503), ['storage_unavailable', 'cart_unavailable', 'catalogue_unavailable']);
  assert.deepEqual(healthIssues({ staleQuota: 1001, stuckWebhooks: 1, stuckEmails: 1, waitingLocks: 1 }, 200, 429),
    ['catalogue_unavailable', 'quota_backlog', 'webhook_backlog', 'email_backlog', 'lock_waiters']);
});
test('ops: healthy daily checks record state without sending mail; tests are explicit', async () => {
  const f = fixture(); assert.equal(await f.run(false), 'healthy'); assert.equal(f.sent.length, 0);
  assert.equal(await f.run(true), 'test-sent'); assert.equal(f.sent.length, 1); assert.equal(f.sent[0]?.report.test, true);
  assert.deepEqual(f.finished, ['ops:v1:test:2026-10-28']);
  assert.match(opsMessage(f.sent[0]!.report).subject, /无真实故障/);
});
test('ops: duplicate claims do not send and retries use the persisted frozen report', async () => {
  const duplicate = fixture({ claim: async () => null }); assert.equal(await duplicate.run(true), 'already-recorded'); assert.equal(duplicate.sent.length, 0);
  const frozen: OpsReport = { day: '2026-10-28', test: false, snapshot: healthy, issues: ['email_backlog'] };
  const retry = fixture({ claim: async () => ({ token: 'retry', report: frozen }) });
  assert.equal(await retry.run(false), 'alert-sent'); assert.deepEqual(retry.sent[0]?.report, frozen);
  assert.match(opsMessage(frozen).text, /交易邮件积压/); assert.match(opsMessage(frozen).html, /计数最多显示/);
});
test('ops: storage outage uses stable provider idempotency without requiring database writes', async () => {
  const f = fixture({ snapshot: async () => { throw Error('private details'); }, probe: async () => { throw Error('network'); },
    claim: async () => { throw Error('must not access storage'); } });
  assert.equal(await f.run(false), 'storage-alert'); assert.equal(await f.run(false), 'storage-alert');
  assert.deepEqual(f.sent[0], f.sent[1]); assert.equal(f.sent[0]?.key, 'ops:v1:storage:2026-10-28');
  assert.doesNotMatch(opsMessage(f.sent[0]!.report).text, /private details|network/);
});
test('ops: failed send never acknowledges; failed acknowledgement permits idempotent retry', async () => {
  const fail = fixture({ send: async () => { throw Error('send failed'); } });
  await assert.rejects(fail.run(true)); assert.equal(fail.finished.length, 0);
  const ack = fixture({ finish: async () => { throw Error('ack failed'); } });
  await assert.rejects(ack.run(true)); await assert.rejects(ack.run(true)); assert.deepEqual(ack.sent[0], ack.sent[1]);
});
test('ops: exact GET exemption retains handler authentication before query or work', async () => {
  let calls = 0; const secret = 'ab'.repeat(32);
  const handler = makeOpsGet({ authorize: h => opsAuthorization(h, [secret]), run: async isTest => { calls++; return isTest ? 'test-sent' : 'healthy'; } });
  const url = 'https://nexauto-neon.vercel.app/api/internal/ops/monitor';
  for (const auth of [undefined, 'Bearer wrong', 'Basic value', 'Bearer ' + 'x'.repeat(264)]) {
    const response = await handler(new Request(url + '?test=invalid', { headers: auth ? { authorization: auth } : {} }));
    assert.equal(response.status, 401); assert.doesNotMatch(await response.text(), /ab|private/);
  }
  assert.equal(calls, 0);
  const headers = { authorization: `Bearer ${secret}` };
  assert.equal((await handler(new Request(url + '?test=0', { headers }))).status, 400);
  assert.equal((await handler(new Request(url + '?unknown=1', { headers }))).status, 400);
  assert.equal((await handler(new Request(url, { headers }))).status, 200);
  assert.equal((await handler(new Request(url + '?test=1', { headers }))).status, 200);
  const base = { hostname: 'nexauto-neon.vercel.app', pathname: '/api/internal/ops/monitor', method: 'GET', production: true };
  assert.equal(siteOriginPolicy(base), 'authenticated-callback');
  assert.equal(siteOriginPolicy({ ...base, method: 'POST' }), 'deny');
  assert.equal(siteOriginPolicy({ ...base, pathname: base.pathname + '/extra' }), 'canonical-redirect');
  assert.equal(opsAuthorization(null, [undefined, 'short']), 503);
  assert.equal(opsAuthorization(`Bearer ${secret}`, [undefined, 'short', secret]), 200);
  assert.equal(opsAuthorization(`Bearer ${'ac'.repeat(32)}`, [secret]), 401);
});
test('ops: runtime errors and invalid result shape stay private', async () => {
  for (const run of [async () => { throw Error('secret'); }, async () => 'unexpected']) {
    const response = await makeOpsGet({ authorize: () => 200, run })(new Request('https://example.test/'));
    assert.equal(response.status, 503); assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.doesNotMatch(await response.text(), /secret|unexpected/);
  }
  assert.equal((await makeOpsGet({ authorize: () => 503, run: async () => 'healthy' })(new Request('https://example.test/'))).status, 503);
});
