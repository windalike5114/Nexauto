import 'server-only';
import { makeVehicleLookup } from '../../../application/vehicle';
import { makeVehicleRepository } from '../../vehicle';
import { createCatalogHandler, createApplicationsHandler, createLegacyVehicleHandler } from '../../../interface/vehicle';
import { vehicleEndpointGuard, vehicleCatalogGuard } from '../vehicle-security';
import { createSupabaseAdminClient } from '@/src/infrastructure/di/database';

function database() {
  const client = createSupabaseAdminClient();
  if (!client) throw new Error('Vehicle catalogue server access unavailable');
  return client;
}
export const vehicleRepository = makeVehicleRepository(database);
export const listVehicleCatalogApplications = (makeId: string, modelId: string, year: number) =>
  vehicleRepository.applications({ makeId, modelId, year });
const lookup = makeVehicleLookup(vehicleRepository);
export const vehicleCatalogGET = createCatalogHandler(lookup, vehicleCatalogGuard);
export const vehicleApplicationsGET = createApplicationsHandler(lookup, vehicleEndpointGuard('applications'));
export const vehicleMakesGET = createLegacyVehicleHandler('makes',lookup,vehicleEndpointGuard('makes'));
export const vehicleModelsGET = createLegacyVehicleHandler('models',lookup,vehicleEndpointGuard('models'));
export const vehicleYearsGET = createLegacyVehicleHandler('years',lookup,vehicleEndpointGuard('years'));
