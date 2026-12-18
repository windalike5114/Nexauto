export type VehicleOption = { id: string; name: string };
export type VehicleModel = VehicleOption & { aliases: string[]; modelIds: string[] };
export type VehicleApplication = {
  id: string; seriesId: string | null; seriesName: string;
  powertrainId: string; engine: string; variantId: string; variantName: string;
  bodyStyle: string; driveType: string; vehicleClass: string; displayEngine?: string;
};
export type VehicleQuery = { makeId: string; modelId: string; year: number };
export type CatalogQuery = { makeId?: string; modelId?: string };
export type Catalog = { makes: VehicleOption[] } | { models: VehicleModel[] } | { years: number[] };

export function exceedsApplicationLimit(applications: readonly unknown[]) {
  return applications.length > 500;
}

export class VehicleSelectionTooBroadError extends Error {
  constructor() { super('Vehicle selection exceeds the configuration limit.'); }
}
