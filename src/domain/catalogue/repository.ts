import type { VehicleContext } from '../vehicle';
import type { CatalogueEntry, CataloguePopularity } from './types';

export interface CatalogueRepository {
  entries(): Promise<CatalogueEntry[]>;
  vehicle(): Promise<VehicleContext | null>;
  match(entries: CatalogueEntry[], vehicle: VehicleContext): Promise<CatalogueEntry[]>;
}
export interface CatalogueSnapshotRepository {entries():Promise<CatalogueEntry[]>}
export interface CatalogueRankingRepository extends CatalogueSnapshotRepository {
  popularity(): Promise<CataloguePopularity[]>;
}

export type CatalogueRead = { entries: CatalogueEntry[]; vehicle: VehicleContext | null; isFitmentUnavailable: boolean };
export type CatalogueReadError = { code: 'CATALOGUE_UNAVAILABLE' };
