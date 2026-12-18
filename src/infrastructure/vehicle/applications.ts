import 'server-only';
import { unstable_cache } from 'next/cache';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { VehicleRepository, VehicleApplication } from '../../domain/vehicle';
import { timeVehicleLookup } from '../observability';
import { mapVehicleApplications, vehicleApplicationProjection, applicationRows } from '../vehicle-data';

export function makeApplicationQuery(database: () => SupabaseClient, listPublicVehicleModels: VehicleRepository['models']) {
return unstable_cache(async (makeId: string, modelId: string, year: number): Promise<VehicleApplication[]> => {
  if (!/^mk_[0-9a-f]{20}$/.test(makeId) || !/^md_[0-9a-f]{20}$/.test(modelId) || !Number.isInteger(year) || year < 1886 || year > 2100) return [];
  const models = await timeVehicleLookup('applications.model-scope', () => listPublicVehicleModels(makeId));
  const model = models.find(entry => entry.modelIds.includes(modelId));
  if (!model) return [];
  const result = await timeVehicleLookup('applications.database', async () => {
    const response = await database()
      .from('vehicle_catalog_applications').select(vehicleApplicationProjection)
      .in('model_id', model.modelIds).eq('years.model_year', year)
      .eq('status', 'active').eq('model.status', 'active')
      .eq('model.library_id', 'standard')
      .eq('model.make_id', makeId).eq('model.make.status', 'active')
      .order('application_id').limit(501);
    if (response.error) throw response.error;
    return response;
  });
  return mapVehicleApplications(applicationRows.parse(result.data ?? []).map(application => ({application})));
}, ["vehicle-catalog-v5-standard-library-applications-r2-model-scope"], { revalidate: 900, tags: ["vehicle-catalog-v5"] });

}
