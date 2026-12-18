import type { VehicleApplication,VehicleModel,VehicleOption } from '../vehicle';
import type { FriendlyVehicleGroup } from '../fitment';

export type FinderSelection = { makeId: string;modelId: string;year: string;groupId: string;code: string;series: string;engine: string;variant: string };
export type FinderMode = 'quick'|'professional';
export type FinderCatalogue = { makes: VehicleOption[];models: VehicleModel[];years: number[];applications: VehicleApplication[];groups: FriendlyVehicleGroup[] };
