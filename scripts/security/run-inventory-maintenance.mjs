import fs from 'node:fs';
import { parseEnv } from 'node:util';
import { z } from 'zod';

const args = process.argv.slice(2);
const run = args.includes('--run-once');
const fileIndex = args.indexOf('--env-file');
const file = fileIndex >= 0 ? args[fileIndex + 1] : undefined;
if (!file) throw new Error('Provide an ignored maintenance environment file using --env-file.');
const env = z.object({ INVENTORY_MAINTENANCE_ORIGIN: z.url(), CRON_SECRET: z.string().min(32).max(256) })
  .parse(parseEnv(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')));
const origin = new URL(env.INVENTORY_MAINTENANCE_ORIGIN);
const local = ['127.0.0.1', 'localhost'].includes(origin.hostname);
if (origin.pathname !== '/' || origin.username || origin.password || origin.search || origin.hash
  || (!local && (origin.protocol !== 'https:' || !['nexautoparts.co.nz', 'www.nexautoparts.co.nz'].includes(origin.hostname)))) {
  throw new Error('Maintenance origin must be an explicit canonical HTTPS or loopback origin.');
}
if (!local && run && !args.includes('--production-approved')) throw new Error('Production execution requires the separate release approval flag.');
const paths = ['/api/internal/inventory/expire', '/api/internal/inventory/health'];
const expiry = z.object({ expired: z.number().int().min(0).max(100) });
const health = z.object({ healthy: z.boolean(), overdueHolds: z.number().int().min(0).max(1001), unresolvedReviews: z.number().int().min(0).max(1001), issues: z.array(z.enum(['expiry-backlog', 'payment-review'])).max(2) });

async function request(path) {
  const response = await fetch(new URL(path, origin), { method: 'GET', redirect: 'error', cache: 'no-store',
    headers: { authorization: `Bearer ${env.CRON_SECRET}` }, signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: await response.json() };
}
async function maintain() {
  if (!run) return { dryRun: true, origin: origin.origin, paths, authorization: 'Bearer [redacted]', scheduleRequired: 'Every minute; health failure must notify the configured operators.' };
  const released = await request(paths[0]);
  if (released.status !== 200) throw new Error('Inventory expiry endpoint failed.');
  const release = expiry.parse(released.body);
  const checked = await request(paths[1]);
  const snapshot = health.parse(checked.body);
  if (checked.status !== 200 || !snapshot.healthy || snapshot.overdueHolds || snapshot.unresolvedReviews || snapshot.issues.length) {
    process.exitCode = 1;
  }
  return { checkedAt: new Date().toISOString(), expired: release.expired, ...snapshot, batchSaturated: release.expired === 100 };
}
try {
  console.log(JSON.stringify(await maintain()));
} catch {
  console.error(JSON.stringify({ healthy: false, error: 'Inventory maintenance unavailable; inspect the secured service logs.' }));
  process.exitCode = 1;
}
