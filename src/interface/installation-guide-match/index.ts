import { vehicleContextSchema } from '../vehicle-context';
import { fitmentJson, type FitmentRequestGuard } from '../fitment';
import type { VehicleContext } from '../../domain/vehicle';
import type { GuideMatch, GuideReadError } from '../../domain/installation-guides';
import type { Result } from '../../domain/result';

async function readBody(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Missing body');
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > 4096) { await reader.cancel(); throw new Error('Body too large'); }
      chunks.push(chunk.value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}

type Dependencies = {
  guard: FitmentRequestGuard;
  read: (vehicle: VehicleContext) => Promise<Result<GuideMatch, GuideReadError>>;
};
export function createGuideMatchHandler(deps: Dependencies) {
  return async (request: Request) => {
    const guard = await deps.guard(request);
    const fail = (code: string, status: number) => fitmentJson({ ok: false, error: { code, message: 'Unable to match this guide.' } }, guard, { status });
    if (guard.response) return fail(guard.response.status === 429 ? 'RATE_LIMITED' : 'GUIDE_UNAVAILABLE', guard.response.status);
    if (request.method !== 'POST' || new URL(request.url).search) return fail('INVALID_REQUEST', 400);
    if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json') return fail('INVALID_CONTENT_TYPE', 415);
    let input: unknown;
    try { input = await readBody(request); } catch { return fail('INVALID_REQUEST', 400); }
    const vehicle = vehicleContextSchema.safeParse(input);
    if (!vehicle.success) return fail('INVALID_REQUEST', 400);
    try {
      const result = await deps.read(vehicle.data);
      if (!result.ok) return fail(result.error.code, result.error.code === 'INVALID_GUIDE_SELECTION' ? 409 : 503);
      return fitmentJson({ ok: true, data: result.value }, guard);
    } catch { return fail('GUIDE_UNAVAILABLE', 503); }
  };
}
