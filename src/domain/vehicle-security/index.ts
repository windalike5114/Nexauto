export type VehicleEndpoint = 'makes' | 'models' | 'years' | 'applications';
export type VehicleLimit = { allowed: boolean; remaining: number; retryAfter: number };
export type VehicleProof = { token: string; ip: string; binding: string; hostname: string };
export type VehicleProtectionInput = Omit<VehicleProof, 'token'> & {
  token: string | null; endpoint: VehicleEndpoint; networkKey: string;
};
export interface VehicleRateLimitStore {
  consume(endpoint: Exclude<VehicleEndpoint, 'makes'>, networkKey: string): Promise<VehicleLimit>;
}
export interface VehicleTokenVerifier { verify(input: VehicleProof): Promise<boolean> }
export type VehicleProtectionError = {
  code: 'INVALID_TOKEN' | 'RATE_LIMITED' | 'SECURITY_UNAVAILABLE'; retryAfter: number;
};
export function vehicleProofBinding(makeId: string, modelId: string, year: string) {
  return [makeId, modelId, year].join('_');
}
