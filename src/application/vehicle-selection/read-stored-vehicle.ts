import { globalVehicleContext, type VehicleBootstrap, type VehicleContext, type VehicleReadError } from '../../domain/vehicle';
import type { Result } from '../../domain/result';
export function makeStoredVehicleReader(deps: {
    read: () => Promise<string | undefined>;
    parse: (raw: string) => VehicleContext | null;
    resolve: (context: VehicleContext) => Promise<{
        vehicle: VehicleContext;
    } | null>;
}) {
    return async (): Promise<Result<VehicleBootstrap, VehicleReadError>> => {
        let savedVehicle: VehicleContext | null = null;
        try {
            const raw = await deps.read();
            if (!raw)
                return { ok: true, value: { status: 'missing', vehicle: null, savedVehicle: null } };
            savedVehicle = deps.parse(raw);
            if (!savedVehicle)
                return { ok: true, value: { status: 'invalid', vehicle: null, savedVehicle: null } };
            const resolved = await deps.resolve(savedVehicle), vehicle = globalVehicleContext(resolved?.vehicle ?? null);
            return { ok: true, value: { status: vehicle ? 'valid' : 'invalid', vehicle, savedVehicle: vehicle ?? savedVehicle } };
        }
        catch {
            return { ok: false, error: { code: 'VEHICLE_CONTEXT_UNAVAILABLE', savedVehicle } };
        }
    };
}
