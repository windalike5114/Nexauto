import type { VehicleOption, VehicleModel, VehicleApplication, VehicleQuery } from './entity';

export interface VehicleRepository {
  makes(): Promise<VehicleOption[]>;
  models(makeId: string): Promise<VehicleModel[]>;
  years(makeId: string, modelId: string): Promise<number[]>;
  applications(query: VehicleQuery): Promise<VehicleApplication[]>;
}
