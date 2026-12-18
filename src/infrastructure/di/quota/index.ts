import { signedCataloguePath, type QuotaStore } from '../../../domain/quota';
import { makeConsumeQuota } from '../../../application/quota';
import { usesCloudflareFitmentProtection } from '../../../interface/fitment-mode';
import { makeFitmentGuard, makeSiteOriginGuard } from '../../../interface/fitment';
import { allowQuotaOrigin, makeDatabaseQuotaStore, quotaHash, trustedQuotaNetwork, quotaSecret, quotaSession, quotaVehicle, verifyProxyOrigin } from '../../quota';

// Edge-safe composition, shared with middleware. No server-only Node APIs.
export function createFitmentRequestGuard(deps: { store: QuotaStore; secret: () => string; network: (request: Request) => string | Promise<string>; production?: () => boolean; edgeOnly?: () => boolean }) {
  return makeFitmentGuard({
    edgeOnly: deps.edgeOnly,
    origin: request => allowQuotaOrigin(request, deps.secret(), deps.production?.()),
    async identity(request) {
      const secret = deps.secret();
      const session = await quotaSession(request, secret);
      const vehicle = quotaVehicle(request);
      const network = await deps.network(request);
      const [networkHash, sessionHash, vehicleHash] = await Promise.all([
        quotaHash(secret, 'network', network), quotaHash(secret, 'session', session.id),
        vehicle ? quotaHash(secret, 'vehicle', vehicle) : null,
      ]);
      return { setCookie: session.setCookie, input: { networkHash, sessionHash, vehicleHash } };
    },
    consume: makeConsumeQuota(deps.store),
  });
}
export const databaseQuotaStore = makeDatabaseQuotaStore();
export const guardFitmentApiRequest = createFitmentRequestGuard({ store: databaseQuotaStore, secret: quotaSecret, network: trustedQuotaNetwork, edgeOnly: usesCloudflareFitmentProtection });
export const guardSiteOrigin = makeSiteOriginGuard({
  production:()=>process.env.NODE_ENV==='production' && process.env.VERCEL_ENV==='production',
  verifyProxy:request=>verifyProxyOrigin(request,process.env.CLOUDFLARE_ORIGIN_SECRET,process.env.CLOUDFLARE_ORIGIN_ENFORCE==='1'),
  signedCatalogueRequest:request=> {
    const pathname=new URL(request.url).pathname;
    const catalogue=signedCataloguePath(pathname);
    return catalogue ? allowQuotaOrigin(request,quotaSecret(),true) : Promise.resolve(false);
  },
});
