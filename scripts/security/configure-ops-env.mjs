import fs from 'node:fs';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
const dir = 'outputs/ops-alerts-20261028';
const cli = 'C:/Users/Sanli/AppData/Local/npm-cache/_npx/46dba4b4f8747427/node_modules/vercel/dist/index.js';
const project = 'prj_XhtfDnaj0DtWZBmWnM1BlzqFcKgz', team = 'team_QfLZmgxpE1WfMPq3qxg7vjxL';
function api(route, method = 'GET', body) {
  const p = spawnSync(process.execPath, [cli, 'api', route, '--method', method, '--raw', ...(body ? ['--input', '-'] : [])],
    { input: body ? JSON.stringify(body) : undefined, encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 4 * 1024 * 1024 });
  assert.equal(p.status, 0, 'Vercel configuration failed; credential response suppressed');
  const result = JSON.parse(p.stdout); assert.ok(!result.error && !result.failed?.length); return result;
}
const route = `/v10/projects/${project}/env?teamId=${team}`;
const selected = ['OPS_ALERT_RECIPIENTS', 'OPS_MONITOR_SECRET', 'CRON_SECRET'];
const before = api(route).envs.filter(row => selected.includes(row.key)).map(({ key, type, target }) => ({ key, type, target }));
console.log(JSON.stringify({ before }));
if (!process.argv.includes('--apply')) process.exit(0);
fs.mkdirSync(`${dir}/private`, { recursive: true });
const filename = `${dir}/private/monitor-secret.txt`;
if (!fs.existsSync(filename)) fs.writeFileSync(filename, randomBytes(32).toString('hex'));
const secret = fs.readFileSync(filename, 'utf8').trim(); assert.match(secret, /^[a-f0-9]{64}$/);
const variables = [{ key: 'OPS_ALERT_RECIPIENTS', value: JSON.stringify(['windalike5104@gmail.com', 'admin@nexautoparts.co.nz']), type: 'encrypted' },
  { key: 'OPS_MONITOR_SECRET', value: secret, type: 'sensitive' }];
const hasCron = before.some(row => row.key === 'CRON_SECRET' && row.target?.includes('production'));
if (!hasCron) variables.push({ key: 'CRON_SECRET', value: secret, type: 'sensitive' });
for (const row of variables) api(`${route}&upsert=true`, 'POST', { ...row, target: ['production'], comment: 'Authorized daily operational monitoring. No customer data.' });
const after = api(route).envs.filter(row => selected.includes(row.key)).map(({ key, type, target }) => ({ key, type, target }));
fs.writeFileSync(`${dir}/env-configuration.json`, JSON.stringify({ at: new Date().toISOString(), before, after, existingCronSecretPreserved: hasCron, secretValuesLogged: false }, null, 2));
console.log(JSON.stringify({ configured: after, secretValuesLogged: false }));
