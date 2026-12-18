import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
const dir = 'outputs/ops-alerts-20261028';
const cli = 'C:/Users/Sanli/AppData/Local/npm-cache/_npx/46dba4b4f8747427/node_modules/vercel/dist/index.js';
const team = 'team_QfLZmgxpE1WfMPq3qxg7vjxL', project = 'prj_XhtfDnaj0DtWZBmWnM1BlzqFcKgz';
function api(route) {
  const p = spawnSync(process.execPath, [cli, 'api', route, '--raw'], { encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 8 * 1024 * 1024 });
  assert.equal(p.status, 0, 'Deployment metadata unavailable'); return JSON.parse(p.stdout);
}
const deployed = JSON.parse(fs.readFileSync(`${dir}/deploy.json`, 'utf8').replace(/^\uFEFF/, ''));
const id = deployed.id ?? deployed.deployment?.id; assert.match(id ?? '', /^dpl_[A-Za-z0-9]+$/);
const metadata = api(`/v13/deployments/${id}?teamId=${team}`); assert.equal(metadata.readyState, 'READY');
const tree = api(`/v6/deployments/${id}/files?teamId=${team}`);
const source = tree.find(row => row.name === 'src'); assert.ok(source);
const files = new Map();
function collect(rows, prefix = '') {
  for (const row of rows) {
    if (row.type === 'directory') collect(row.children ?? [], prefix + row.name + '/');
    else files.set(prefix + row.name, row.uid);
  }
}
collect(source.children ?? []);
const manifest = JSON.parse(fs.readFileSync(`${dir}/source-manifest.json`, 'utf8'));
assert.equal(files.size, manifest.files.length); assert.equal(files.size, 834);
for (const row of manifest.files) {
  const bytes = fs.readFileSync(`${manifest.isolatedSource}/${row.path}`);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), row.sha256, row.path);
  assert.equal(files.get(row.path), createHash('sha1').update(bytes).digest('hex'), `Remote source differs: ${row.path}`);
}
assert.ok(files.has('middleware.ts')); assert.ok(files.has('vercel.json')); assert.ok(files.has('app/api/internal/ops/monitor/route.ts'));
for (const name of files.keys()) assert.ok(!/^src\/(domain|application|infrastructure|interface)\/checkout\//.test(name) && !/^src\/infrastructure\/di\/checkout(?:\.ts|\/index\.ts)$/.test(name));
assert.ok(metadata.env.includes('CRON_SECRET') && metadata.env.includes('OPS_ALERT_RECIPIENTS'));
assert.deepEqual(metadata.crons.map(({ path, schedule }) => ({ path, schedule })), [{ path: '/api/internal/ops/monitor', schedule: '0 21 * * *' }]);
const projectData = api(`/v9/projects/${project}?teamId=${team}`);
const bypass = Object.entries(projectData.protectionBypass ?? {}).find(([, row]) => row.scope === 'automation-bypass')?.[0]; assert.ok(bypass);
const monitorSecret = fs.readFileSync(`${dir}/private/monitor-secret.txt`, 'utf8').trim();
const checks = [];
for (const [path, method, expected, extra] of [
  ['/cart', 'GET', 308, {}], ['/checkout', 'GET', 308, {}], ['/api/account', 'GET', 403, {}],
  ['/api/stripe/webhook', 'POST', 400, {}], ['/api/webhooks/resend', 'POST', 400, {}],
  ['/api/internal/recovery/webhooks', 'POST', 401, {}], ['/api/internal/recovery/emails', 'POST', 401, {}],
  ['/api/internal/recovery/reconciliation', 'POST', 401, {}],
  ['/api/internal/ops/monitor', 'GET', 401, {}], ['/api/internal/ops/monitor', 'GET', 401, { Authorization: 'Bearer wrong' }],
  ['/api/internal/ops/monitor?test=0', 'GET', 400, { Authorization: `Bearer ${monitorSecret}` }],
  ['/api/internal/ops/monitor', 'POST', 403, {}],
]) {
  const r = await fetch(`https://${metadata.url}${path}`, { method, redirect: 'manual', signal: AbortSignal.timeout(20000),
    headers: { ...extra, 'x-vercel-protection-bypass': bypass, 'Content-Type': 'application/json' }, ...(method === 'POST' ? { body: '{}' } : {}) });
  await r.body?.cancel(); checks.push({ path, method, status: r.status, expected }); assert.equal(r.status, expected, path);
}
const report = { checkedAt: new Date().toISOString(), deployment: id, url: metadata.url, remoteFiles: files.size,
  allRemoteSourceHashesMatch: true, b4Included: false, crons: metadata.crons.map(({ path, schedule }) => ({ path, schedule })), checks, passed: checks.length, secretValuesRetained: false };
fs.writeFileSync(`${dir}/candidate-verification.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ deployment: id, files: files.size, passed: checks.length, b4Included: false }));
