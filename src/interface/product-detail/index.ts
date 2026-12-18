import type { ProductVehicleDetail, ProductDetailError, ProductCompatibility } from '../../domain/product-detail';
import type { VehicleContext } from '../../domain/vehicle';
import type { Result } from '../../domain/result';
import { bulbFitmentPositionLabels } from '../fitment';
export type ProductVehicleView = {
    vehicle: VehicleContext | null;
    vehicleFitmentStatus: ProductCompatibility['status'] | 'not-selected';
    vehicleFitmentCondition?: string;
    vehiclePositions?: string[];
    vehicleLabel: string;
    vehicleDetail: string;
};
export function makeProductVehicleView<Product>(read: (product: Product) => Promise<Result<ProductVehicleDetail, ProductDetailError>>) {
    return async (product: Product): Promise<ProductVehicleView> => {
        const result = await read(product);
        const vehicle = result.ok ? result.value.vehicle : result.error.vehicle;
        const positions = result.ok && vehicle && result.value.compatibility?.status==='fits'
            ? bulbFitmentPositionLabels(result.value.compatibility.positions) : [];
        return {
            vehicle,
            vehicleFitmentStatus: result.ok ? result.value.compatibility?.status ?? 'not-selected' : 'unavailable',
            vehicleFitmentCondition: result.ok ? result.value.compatibility?.condition : undefined,
            ...(positions.length ? {vehiclePositions:positions} : {}),
            vehicleLabel: vehicle ? [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(' ') : '',
            vehicleDetail: vehicle ? [vehicle.chassis, vehicle.bodyConfiguration, vehicle.engine].filter(Boolean).join(' · ') : '',
        };
    };
}
