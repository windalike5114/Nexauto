import type { Result } from '../../domain/result';
import type { VehicleBootstrap, VehicleReadError } from '../../domain/vehicle';
export function bootstrapView(result: Result<VehicleBootstrap, VehicleReadError>): VehicleBootstrap {
    return result.ok ? result.value : { status: 'unavailable', vehicle: null, savedVehicle: result.error.savedVehicle };
}
