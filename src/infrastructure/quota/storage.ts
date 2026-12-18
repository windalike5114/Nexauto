import {z} from 'zod';
import {QuotaStorageError, type QuotaInput, type QuotaStore, type QuotaFailureDetails} from '../../domain/quota';

const quotaRow = z.object({
  allowed:z.boolean(), reason:z.enum(['request_rate','vehicle_quota']).nullable(),
  request_limit:z.number().int().nonnegative(), remaining:z.number().int().nonnegative(),
  reset_after:z.number().int().nonnegative(), retry_after:z.number().int().nonnegative(),
  vehicle_limit:z.number().int().nonnegative(), vehicle_remaining:z.number().int().nonnegative(),
  daily_vehicle_limit:z.number().int().nonnegative(), daily_vehicle_remaining:z.number().int().nonnegative(),
});
const failureRow = z.object({code: z.string()});
type Configuration = {url?: string; secret?: string};
type Dependencies = {configuration?: () => Configuration; transport?: typeof fetch; timeoutMs?: number; pause?: () => Promise<void>};

function failure(reason: QuotaFailureDetails['reason'], started: number, attempts: number, extra: Partial<QuotaFailureDetails> = {}) {
  return new QuotaStorageError({reason, elapsedMs: Math.round(performance.now() - started), attempts, ...extra});
}
async function request(input: QuotaInput, config: Configuration, deps: Dependencies, started: number, attempt: number) {
  const controller = new AbortController();
  const remaining = Math.max(1, (deps.timeoutMs ?? 4500) - (performance.now() - started));
  const timer = setTimeout(() => controller.abort(), remaining);
  const secret = config.secret ?? '';
  try {
    const response = await (deps.transport ?? fetch)(`${config.url}/rest/v1/rpc/consume_fitment_quota`, {
      method: 'POST', cache: 'no-store', signal: controller.signal,
      headers: {apikey: secret, ...(secret.startsWith('eyJ') ? {Authorization: `Bearer ${secret}`} : {}), 'Content-Type': 'application/json'},
      body: JSON.stringify({p_network_hash: input.networkHash, p_session_hash: input.sessionHash, p_vehicle_hash: input.vehicleHash, p_request_class: input.requestClass}),
    });
    return await parse(response, started, attempt);
  } catch (error) {
    if (error instanceof QuotaStorageError && !controller.signal.aborted) throw error;
    throw failure(controller.signal.aborted ? 'timeout' : 'network', started, attempt);
  } finally {
    clearTimeout(timer);
  }
}
async function parse(response: Response, started: number, attempt: number) {
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const code = failureRow.safeParse(body);
    const databaseCode = code.success && ['55P03', '57014', 'PGRST003'].includes(code.data.code) ? code.data.code : undefined;
    if (databaseCode === '55P03' || databaseCode === '57014' || databaseCode === 'PGRST003') {
      throw failure(databaseCode === '55P03' ? 'busy' : 'timeout', started, attempt, {status: response.status, databaseCode});
    }
    throw failure('http', started, attempt, {status: response.status});
  }
  const parsed = quotaRow.safeParse(body);
  if (!parsed.success) throw failure('invalid-response', started, attempt);
  const row = parsed.data;
  return {allowed: row.allowed, reason: row.reason, retryAfterSeconds: Math.max(1, row.retry_after),
    limit: row.request_limit, remaining: row.remaining, resetAfterSeconds: row.reset_after, vehicleLimit: row.vehicle_limit,
    vehicleRemaining: row.vehicle_remaining, dailyVehicleLimit: row.daily_vehicle_limit, dailyVehicleRemaining: row.daily_vehicle_remaining};
}
async function consume(input: QuotaInput, deps: Dependencies) {
  const started = performance.now();
  const config = deps.configuration?.() ?? {url: process.env.NEXT_PUBLIC_SUPABASE_URL, secret: process.env.SUPABASE_SERVICE_ROLE_KEY};
  if (!config.url || !config.secret) throw failure('configuration', started, 0);
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      return await request(input, config, deps, started, attempt);
    } catch (error) {
      // Only a lock-timeout response proves PostgreSQL rolled back before quota consumption.
      if (!(error instanceof QuotaStorageError) || error.details.reason !== 'busy' || attempt === 2) throw error;
      await (deps.pause?.() ?? new Promise(resolve => setTimeout(resolve, 80 + Math.floor(Math.random() * 80))));
    }
  }
  throw failure('busy', started, 2);
}
export function makeDatabaseQuotaStore(deps: Dependencies = {}): QuotaStore {
  return {consume: input => consume(input, deps)};
}
