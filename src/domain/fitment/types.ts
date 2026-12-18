import type { VehicleApplication } from '../vehicle';
export type FriendlyApplication = VehicleApplication;
export type FriendlyVehicleGroup = { id: string; name: string; applications: FriendlyApplication[] };
export type FitmentStatus = 'fits' | 'conditional' | 'not-listed' | 'unavailable';
export type ProductFitment = { applicationId: string; variantId: string; position: string };
export type WiperEvidence = {
  applicationId: string; configurationId: string;
  driverLengthIn: number | null; passengerLengthIn: number | null; rearLengthIn: number | null;
  frontConnector: string | null; rearConnector: string | null;
  frontBladeCount?: 1 | 2 | null;
};
export type FitmentProduct = { sku: string; variantId?: string; category: string; positions?: string[]; frontPair?: number[]; frontSingle?:number; rearLength?: number };
export type FitmentDecision = { status: FitmentStatus; matchedApplicationIds: string[]; conditions: string[]; matchedPositions?: string[] };
export interface FitmentRepository {
  products: (ids: string[]) => Promise<ProductFitment[]>;
  wipers: (ids: string[]) => Promise<WiperEvidence[]>;
}
