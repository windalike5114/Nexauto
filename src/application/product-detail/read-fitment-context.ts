import type { FitmentProduct } from '../../domain/fitment';
import type { ProductFitmentContextRepository, ProductVehicleDetail, ProductDetailError } from '../../domain/product-detail';
import type { VehicleContext } from '../../domain/vehicle';
import type { Result } from '../../domain/result';

export function makeReadProductFitmentContext(repository: ProductFitmentContextRepository) {
    return async (product: FitmentProduct): Promise<Result<ProductVehicleDetail, ProductDetailError>> => {
        let vehicle: VehicleContext | null = null;
        try {
            vehicle = await repository.vehicle();
            if (!vehicle) return { ok: true, value: { vehicle, compatibility: null } };
            const ids = await repository.applicationIds(vehicle);
            const decision = await repository.fitment(ids, product);
            const compatibility = { status: decision.status, condition: decision.conditions.join(' / '),
                positions: decision.status === 'fits' ? decision.matchedPositions : undefined };
            return { ok: true, value: { vehicle, compatibility } };
        } catch {
            return { ok: false, error: { code: 'PRODUCT_CONTEXT_UNAVAILABLE', vehicle } };
        }
    };
}
