import type { VehicleContext } from './context';
import type { VehicleApplication } from './entity';

export type VehicleSelection={applications:VehicleApplication[];vehicle:VehicleContext};
export type VehicleSelectionError={code:'VEHICLE_SELECTION_UNAVAILABLE'};
export type VehicleReadError={code:'VEHICLE_CONTEXT_UNAVAILABLE';savedVehicle:VehicleContext|null};
