import type { Result } from '../../domain/result';
import type { VehicleRepository } from '../../domain/vehicle';
import type { WiperReader } from '../../domain/storefront-read';
import type { WiperSet } from '../../domain/storefront';
import { checkoutLinkVehicle, checkoutLinkProductAvailable, type CheckoutLinkRequest, type CheckoutLinkSelection, type CheckoutLinkError } from '../../domain/checkout-link';
import { frontWiperFitmentProduct, wiperDecision, type FitmentRepository } from '../../domain/fitment';
import { wiperCartLines } from '../../domain/cart';

type Dependencies = {
  vehicles: Pick<VehicleRepository, 'makes' | 'models' | 'applications'>;
  wipers: Pick<WiperReader, 'getWiperSetBySku'>;
  fitments: Pick<FitmentRepository, 'wipers'>;
  image: (product: WiperSet) => string;
};
export function makePrepareCheckoutLink(deps: Dependencies) {
  return async (request: CheckoutLinkRequest): Promise<Result<CheckoutLinkSelection, CheckoutLinkError>> => {
    try {
      const [makes, models, applications, product] = await Promise.all([
        deps.vehicles.makes(), deps.vehicles.models(request.makeId),
        deps.vehicles.applications({ makeId: request.makeId, modelId: request.modelId, year: request.year }),
        deps.wipers.getWiperSetBySku(request.sku),
      ]);
      const vehicle = checkoutLinkVehicle(request, makes, models, applications);
      if (!vehicle) return { ok: false, error: { code: 'VEHICLE_UNAVAILABLE' } };
      if (!checkoutLinkProductAvailable(product, request.qty)) return { ok: false, error: { code: 'PRODUCT_UNAVAILABLE' } };
      const evidence = await deps.fitments.wipers(request.applicationIds);
      const decision = wiperDecision(request.applicationIds, frontWiperFitmentProduct(product), evidence);
      if (decision.status !== 'fits') return { ok: false, error: { code: 'FITMENT_UNCONFIRMED' } };
      const items = wiperCartLines({ pair: product, rear: null, includeRear: false, vehicle, checkedVehicle: vehicle,
        status: decision.status, imageUrl: deps.image(product) }).map(item => ({ ...item, qty: request.qty }));
      return { ok: true, value: { vehicle, items } };
    } catch { return { ok: false, error: { code: 'LINK_UNAVAILABLE' } }; }
  };
}
