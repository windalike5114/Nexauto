import 'server-only';
import { makeProtectVehicleRequest } from '../../../application/vehicle-security';
import { makeRedisVehicleLimiter, makeTurnstileVerifier, vehicleNetworkIdentity } from '../../ratelimit';
import { makeVehicleSecurityGuard } from '../../../interface/vehicle-security';
import { quotaSecret } from '../../quota';
import { guardFitmentApiRequest } from '../quota';
import { usesCloudflareFitmentProtection } from '../../../interface/fitment-mode';

const production = () => process.env.VERCEL_ENV === 'production';
const protect = makeProtectVehicleRequest({
  rates: makeRedisVehicleLimiter(() => ({ url: process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN,
    namespace: `nexauto:vehicle:v1:${process.env.VERCEL_ENV ?? 'development'}` })),
  tokens: makeTurnstileVerifier(() => ({ secret: process.env.TURNSTILE_SECRET,
    hostnames: (process.env.TURNSTILE_HOSTNAMES ?? '').split(',').map(host => host.trim()).filter(Boolean), production: production() })),
});
export const vehicleEndpointGuard = makeVehicleSecurityGuard({ protect, shared: guardFitmentApiRequest, edgeOnly: usesCloudflareFitmentProtection,
  identity: request => vehicleNetworkIdentity(request, { signingSecret: quotaSecret(),
    originSecret: process.env.CLOUDFLARE_ORIGIN_SECRET, production: production() }) });
export function vehicleCatalogGuard(request: Request) {
  const params = new URL(request.url).searchParams;
  return vehicleEndpointGuard(params.has('modelId') ? 'years' : params.has('makeId') ? 'models' : 'makes')(request);
}
