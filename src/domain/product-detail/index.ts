import type { VehicleContext } from '../vehicle';
import type { FitmentStatus, FitmentProduct, FitmentDecision } from '../fitment';
export type ProductCompatibility = {
    status: FitmentStatus;
    condition?: string;
    positions?: string[];
};
export type ProductVehicleDetail = {
    vehicle: VehicleContext | null;
    compatibility: ProductCompatibility | null;
};
export type ProductDetailError = {
    code: 'PRODUCT_CONTEXT_UNAVAILABLE';
    vehicle: VehicleContext | null;
};
export interface ProductDetailRepository {
    vehicle(): Promise<VehicleContext | null>;
    compatibility(sku: string, vehicle: VehicleContext): Promise<ProductCompatibility>;
}
export interface ProductFitmentContextRepository {
    vehicle(): Promise<VehicleContext | null>;
    applicationIds(vehicle: VehicleContext): Promise<string[]>;
    fitment(ids: string[], product: FitmentProduct): Promise<FitmentDecision>;
}
