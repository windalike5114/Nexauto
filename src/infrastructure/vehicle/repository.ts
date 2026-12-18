import type { VehicleRepository } from '../../domain/vehicle';
import type { SupabaseClient } from '@supabase/supabase-js';
import { makePublicVehicleQueries } from './public-catalog';
import { makeApplicationQuery } from './applications';

export function makeVehicleRepository(database: () => SupabaseClient): VehicleRepository {
  const navigation = makePublicVehicleQueries(database);
  const applications = makeApplicationQuery(database, navigation.models);
  return {
    ...navigation,
    applications: query => applications(query.makeId, query.modelId, query.year),
  };
}
