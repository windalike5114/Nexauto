import { z } from 'zod';
import type { makeProtectVehicleRequest } from '../../application/vehicle-security';
import { vehicleProofBinding, type VehicleEndpoint } from '../../domain/vehicle-security';
import { createBaseHeaders } from '../fitment';
type VehicleGuard = (request: Request) => Promise<{ headers: Headers; response: Response | null }>;

const token = z.string().min(1).max(2048).refine(value => !/\s/.test(value));
export function vehicleApiError(code: string, message: string, status: number, headers: Headers) {
  return Response.json({ ok: false, error: { code, message } }, { status, headers });
}
function proof(request: Request) {
  const params = new URL(request.url).searchParams, values = params.getAll('token');
  const header = request.headers.get('x-turnstile-token');
  if (values.length > 1 || header && values.length && header !== values[0]) return null;
  const parsed = token.safeParse(header ?? values[0]);
  return parsed.success ? parsed.data : null;
}
async function sharedGuard(request: Request, shared: VehicleGuard, headers: Headers) {
  const guard = await shared(request);
  guard.headers.forEach((value, name) => { if (!headers.has(name)) headers.set(name, value); });
  if (!guard.response) return null;
  const body = z.object({ error: z.string(), code: z.string().optional() }).safeParse(await guard.response.json());
  return vehicleApiError(body.success ? body.data.code ?? 'REQUEST_REJECTED' : 'SECURITY_UNAVAILABLE',
    body.success ? body.data.error : 'Vehicle lookup is temporarily unavailable.', guard.response.status, headers);
}
type Dependencies = {
  edgeOnly?: () => boolean;
  protect: ReturnType<typeof makeProtectVehicleRequest>;
  identity(request: Request): Promise<{ ip: string; networkKey: string }>;
  shared: VehicleGuard;
};
async function protect(request: Request, endpoint: VehicleEndpoint, deps: Dependencies, headers: Headers) {
  if (endpoint === 'makes') return null;
  const supplied = endpoint === 'applications' ? proof(request) : null;
  if (endpoint === 'applications' && !supplied) return vehicleApiError('INVALID_TOKEN', 'Vehicle verification is required.', 403, headers);
  const url = new URL(request.url), params = url.searchParams;
  const identity = await deps.identity(request);
  const result = await deps.protect({ ...identity, endpoint, token: supplied, hostname: url.hostname,
    binding: vehicleProofBinding(params.get('makeId') ?? '', params.get('modelId') ?? '', params.get('year') ?? '') });
  if (!result.ok) {
    if (result.error.retryAfter) headers.set('Retry-After', String(result.error.retryAfter));
    const status = result.error.code === 'INVALID_TOKEN' ? 403 : result.error.code === 'RATE_LIMITED' ? 429 : 503;
    return vehicleApiError(result.error.code, status === 403 ? 'Vehicle verification failed. Please retry.'
      : status === 429 ? 'Too many vehicle requests. Please retry shortly.' : 'Vehicle lookup is temporarily unavailable.', status, headers);
  }
  if (result.value) {
    headers.set('RateLimit-Limit', '30'); headers.set('RateLimit-Remaining', String(result.value.remaining));
    headers.set('RateLimit-Policy', '30;w=60');
  }
  return sharedGuard(request, deps.shared, headers);
}
export function makeVehicleSecurityGuard(deps: Dependencies) {
  return (endpoint: VehicleEndpoint): VehicleGuard => async request => {
    const headers = createBaseHeaders();
    if (deps.edgeOnly?.()) return { headers, response: await sharedGuard(request, deps.shared, headers) };
    headers.set('X-Vehicle-Protection', 'turnstile-redis-v1');
    try { return { headers, response: await protect(request, endpoint, deps, headers) }; }
    catch {
      headers.set('Retry-After', '10');
      return { headers, response: vehicleApiError('SECURITY_UNAVAILABLE', 'Vehicle lookup is temporarily unavailable.', 503, headers) };
    }
  };
}
