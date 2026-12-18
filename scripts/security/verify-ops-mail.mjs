import fs from 'node:fs';
import assert from 'node:assert/strict';
const dir = 'outputs/ops-alerts-20261028';
const secret = fs.readFileSync(`${dir}/private/monitor-secret.txt`, 'utf8').trim();
assert.match(secret, /^[a-f0-9]{64}$/);
const release = JSON.parse(fs.readFileSync(`${dir}/production-verification.json`, 'utf8'));
assert.equal(release.passed, 20); assert.equal(release.rolledBack, false);
async function invoke(query) {
  const r = await fetch(`https://nexautoparts.co.nz/api/internal/ops/monitor${query}`, {
    headers: { Authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(60000), redirect: 'manual', cache: 'no-store',
  });
  const body = await r.json();
  assert.equal(r.status, 200, `Monitor returned ${r.status}; private details suppressed`);
  assert.ok(['test-sent', 'already-recorded', 'healthy', 'alert-sent', 'storage-alert'].includes(body.status));
  return { status: r.status, result: body.status };
}
const test = await invoke('?test=1'); assert.ok(['test-sent', 'already-recorded'].includes(test.result));
const duplicate = await invoke('?test=1'); assert.equal(duplicate.result, 'already-recorded');
const daily = await invoke('');
const report = { at: new Date().toISOString(), deployment: release.candidate,
  recipients: ['windalike5104@gmail.com', 'admin@nexautoparts.co.nz'], test, duplicate, daily, secretValuesLogged: false,
  cadence: 'daily', automaticScheduledInvocationObserved: false, inboxReceiptConfirmed: false };
fs.writeFileSync(`${dir}/mail-invocation.json`, JSON.stringify(report, null, 2)); console.log(JSON.stringify(report));
