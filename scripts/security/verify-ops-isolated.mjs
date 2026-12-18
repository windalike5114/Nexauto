import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync, spawn } from 'node:child_process';
const exe = 'outputs/b3-security-20261028/runtime/pgsql/bin/psql.exe';
const args = ['-X', '-q', '-h', '127.0.0.1', '-p', '55437', '-U', 'postgres', '-d', 'nexauto_ops_isolated', '-v', 'ON_ERROR_STOP=1', '-tA'];
let passed = 0;
function sql(query, expectedSuccess = true) {
  const p = spawnSync(exe, args, { input: query, encoding: 'utf8', windowsHide: true });
  assert.equal(p.status === 0, expectedSuccess, expectedSuccess ? p.stderr : 'Restricted role unexpectedly allowed');
  return p.stdout.trim();
}
function check(query, expected) { assert.equal(sql(query), expected); passed++; }
check("select current_database();", 'nexauto_ops_isolated');
for (const role of ['anon', 'authenticated']) {
  sql(`set role ${role}; select public.operational_health_snapshot();`, false); passed++;
  sql(`set role ${role}; select * from public.ops_monitor_runs;`, false); passed++;
  check(`select has_table_privilege('${role}','public.ops_monitor_runs','INSERT,UPDATE,DELETE,SELECT');`, 'f');
}
check("set role service_role; select public.operational_health_snapshot();", '{"staleQuota": 0, "stuckEmails": 0, "waitingLocks": 0, "stuckWebhooks": 0}');
sql(`insert into public.email_events(type,recipient,status,created_at) values
  ('order_confirmation','synthetic@example.invalid','queued',now()-interval '1 hour'),
  ('operational_alert','synthetic@example.invalid','failed_retryable',now()-interval '1 hour'),
  ('order_confirmation','synthetic@example.invalid','sent',now()-interval '1 hour');
insert into public.stripe_webhook_events(stripe_event_id,event_type,status,first_received_at) values
  ('evt_ops_synthetic','synthetic','failed_retryable',now()-interval '1 hour');
insert into public.fitment_quota_buckets(subject_hash,scope,window_seconds,window_start,expires_at)
  select repeat('a',64),'api',60,n,now()-interval '2 hours' from generate_series(1,1002) n;`);
check("set role service_role; select public.operational_health_snapshot();", '{"staleQuota": 1001, "stuckEmails": 1, "waitingLocks": 0, "stuckWebhooks": 1}');
const key = 'ops:v1:test:2026-10-28';
const report = JSON.stringify({ day: '2026-10-28', test: true, snapshot: null, issues: [] });
const command = `set role service_role; select public.claim_operational_report('${key}','${report}'::jsonb);`;
async function concurrent() {
  return new Promise((resolve, reject) => {
    const p = spawn(exe, args, { windowsHide: true }); let stdout = '', stderr = '';
    p.stdout.on('data', b => stdout += b); p.stderr.on('data', b => stderr += b);
    p.on('error', reject); p.on('exit', code => code === 0 ? resolve(stdout.trim()) : reject(Error(stderr)));
    p.stdin.end(command);
  });
}
const claims = await Promise.all([concurrent(), concurrent(), concurrent(), concurrent()]);
assert.equal(claims.filter(Boolean).length, 1); passed++;
const first = JSON.parse(claims.find(Boolean)); assert.deepEqual(first.report, JSON.parse(report)); passed++;
check(`set role service_role; select public.finish_operational_report('${key}','00000000-0000-4000-8000-000000000000','synthetic');`, 'f');
sql(`update public.ops_monitor_runs set lease_until=now()-interval '1 second' where run_key='${key}';`);
const next = JSON.parse(sql(command)); assert.notEqual(first.token, next.token); passed++;
assert.deepEqual(next.report, first.report); passed++;
check(`set role service_role; select public.finish_operational_report('${key}','${first.token}','synthetic');`, 'f');
check(`set role service_role; select public.finish_operational_report('${key}','${next.token}','synthetic');`, 't');
check(command, '');
const health = JSON.stringify({ day: '2026-10-28', test: false, snapshot: { staleQuota: 0, stuckWebhooks: 0, stuckEmails: 0, waitingLocks: 0 }, issues: [] });
sql(`set role service_role; select public.claim_operational_report('ops:v1:health:2026-10-28','${health}'::jsonb);`);
sql("update public.ops_monitor_runs set lease_until=now()-interval '1 second' where run_key like 'ops:v1:health:%';");
check(`set role service_role; select public.claim_operational_report('ops:v1:health:2026-10-28','${health}'::jsonb);`, '');
sql(`set role service_role; select public.claim_operational_report('ops:v1:test:2026-10-29','${report}'::jsonb);`, false); passed++;
check("select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('operational_health_snapshot','claim_operational_report','finish_operational_report') and not prosecdef and proconfig @> array['search_path=\"\"','statement_timeout=5s'];", '3');
const result = { at: new Date().toISOString(), database: 'nexauto_ops_isolated', passed, failed: 0, productionBusinessDataTouched: false, concurrentClaimants: 4, syntheticOnly: true };
fs.writeFileSync('outputs/ops-alerts-20261028/isolated-postgres.json', JSON.stringify(result, null, 2)); console.log(JSON.stringify(result));
