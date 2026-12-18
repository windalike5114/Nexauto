import type { ProductDetailRepository, ProductVehicleDetail, ProductDetailError } from '../../domain/product-detail';
import type { Result } from '../../domain/result';
import type { VehicleContext } from '../../domain/vehicle';
export function makeProductDetailReader(repository: ProductDetailRepository) {
    return async (sku: string): Promise<Result<ProductVehicleDetail, ProductDetailError>> => {
        let vehicle: VehicleContext | null = null;
        try {
            vehicle = await repository.vehicle();
            const compatibility = vehicle ? await repository.compatibility(sku, vehicle) : null;
            return { ok: true, value: { vehicle, compatibility } };
        }
        catch {
            return { ok: false, error: { code: 'PRODUCT_CONTEXT_UNAVAILABLE', vehicle } };
        }
    };
}
