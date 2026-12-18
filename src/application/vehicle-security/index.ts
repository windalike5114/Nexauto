import type { Result } from '../../domain/result';
import type { VehicleProtectionInput, VehicleProtectionError, VehicleLimit,
  VehicleRateLimitStore, VehicleTokenVerifier } from '../../domain/vehicle-security';

export function makeProtectVehicleRequest(ports: { rates: VehicleRateLimitStore; tokens: VehicleTokenVerifier }) {
  return async (input: VehicleProtectionInput): Promise<Result<VehicleLimit | null, VehicleProtectionError>> => {
    if (input.endpoint === 'makes') return { ok: true, value: null };
    if (input.endpoint === 'applications' && !input.token) {
      return { ok: false, error: { code: 'INVALID_TOKEN', retryAfter: 0 } };
    }
    try {
      const limit = await ports.rates.consume(input.endpoint, input.networkKey);
      if (!limit.allowed) return { ok: false, error: { code: 'RATE_LIMITED', retryAfter: limit.retryAfter } };
      if (input.endpoint === 'applications' && input.token && !await ports.tokens.verify({ ...input, token: input.token })) {
        return { ok: false, error: { code: 'INVALID_TOKEN', retryAfter: 0 } };
      }
      return { ok: true, value: limit };
    } catch {
      return { ok: false, error: { code: 'SECURITY_UNAVAILABLE', retryAfter: 10 } };
    }
  };
}
