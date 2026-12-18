import { exceedsApplicationLimit, VehicleSelectionTooBroadError, type VehicleRepository, type VehicleQuery } from '../../domain/vehicle';
import type { Result } from '../../domain/result';
import { makeVehicleCatalogLookup } from './catalog';

export type VehicleError = 'LOOKUP_UNAVAILABLE' | 'SELECTION_TOO_BROAD';

export function makeVehicleLookup(repository: VehicleRepository) {
  return {
    catalog: makeVehicleCatalogLookup(repository),
    async applications(query: VehicleQuery) {
      try {
        const applications = await repository.applications(query);
        if (exceedsApplicationLimit(applications)) return { ok: false, error: 'SELECTION_TOO_BROAD' } satisfies Result<never, VehicleError>;
        return { ok: true, value: { applications } } satisfies Result<{ applications: typeof applications }, VehicleError>;
      } catch (error) {
        if (error instanceof VehicleSelectionTooBroadError) return { ok: false, error: 'SELECTION_TOO_BROAD' } satisfies Result<never, VehicleError>;
        return { ok: false, error: 'LOOKUP_UNAVAILABLE' } satisfies Result<never, VehicleError>;
      }
    },
  };
}
