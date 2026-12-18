export type QuotaInput = { networkHash: string; sessionHash: string; vehicleHash: string | null; requestClass: 'api' | 'page' };
export type QuotaDecision = {
  allowed: boolean; reason: null | 'request_rate' | 'vehicle_quota'; retryAfterSeconds: number;
  limit: number; remaining: number; resetAfterSeconds: number; vehicleLimit: number;
  vehicleRemaining: number; dailyVehicleLimit: number; dailyVehicleRemaining: number;
};
export interface QuotaStore { consume(input: QuotaInput): Promise<QuotaDecision> }
export { cataloguePagePolicy, siteOriginPolicy, signedCataloguePath, authenticatedCallback } from './page-policy';
export {QuotaStorageError} from './failure';
export type {QuotaFailureDetails} from './failure';
