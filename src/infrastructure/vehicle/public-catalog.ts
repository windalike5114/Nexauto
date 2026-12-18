import 'server-only';
import { unstable_cache } from 'next/cache';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { groupCatalogModels } from '../../domain/vehicle';
import { timeVehicleLookup } from '../observability';
const makeRows = z.array(z.object({make_id:z.string(),name:z.string()}));
const modelRows = z.array(z.object({model_id:z.string(),name:z.string(),make:z.object({name:z.string()})}));
const yearRows = z.array(z.object({model_year:z.number().int()}));

export function makePublicVehicleQueries(database: () => SupabaseClient) {
const listPublicVehicleMakes = unstable_cache(async () => timeVehicleLookup('catalog.makes.origin', async () => {
  const {data,error} = await database().from('vehicle_catalog_makes').select('make_id,name').order('name').limit(101);
  if (error || !data || data.length > 100) throw new Error('Vehicle make lookup unavailable');
  const priority=['TOYOTA','FORD','MAZDA','NISSAN','MITSUBISHI','HONDA','SUBARU','HYUNDAI','KIA','SUZUKI'];
  return makeRows.parse(data).map(row=>({id:row.make_id,name:row.name})).sort((a,b)=>{
    const ai=priority.indexOf(a.name.toUpperCase()),bi=priority.indexOf(b.name.toUpperCase());
    return (ai<0?999:ai)-(bi<0?999:bi) || a.name.localeCompare(b.name);
  });
}), ['public-vehicle-makes-security-v1'], {revalidate:3600,tags:['vehicle-catalog-v5']});

const listPublicVehicleModels = unstable_cache(async (makeId:string) => timeVehicleLookup('catalog.models.origin', async () => {
  // Preserve observed-year membership without aggregating every application year.
  // Both nested relations are capped existence checks, never a configuration export.
  const {data,error} = await database().from('vehicle_catalog_models')
    .select('model_id,name,make:vehicle_catalog_makes!inner(name,status),applications:vehicle_catalog_applications!inner(years:vehicle_catalog_application_years!inner(model_year))')
    .eq('make_id',makeId).eq('library_id','standard').eq('status','active').eq('make.status','active').eq('applications.status','active')
    .order('model_id').limit(501)
    .limit(1,{referencedTable:'applications'}).limit(1,{referencedTable:'applications.years'});
  if (error || !data || data.length > 500) throw new Error('Vehicle model lookup unavailable');
  const rows = modelRows.parse(data);
  return groupCatalogModels(rows[0]?.make.name ?? '', rows.map(row=>({id:row.model_id,name:row.name,years:[]})))
    .map(({id,name,aliases,modelIds})=>({id,name,aliases,modelIds}));
}), ['public-vehicle-models-library-v1'], {revalidate:3600,tags:['vehicle-catalog-v5']});

const listPublicVehicleYears = unstable_cache(async (makeId:string,modelId:string) => timeVehicleLookup('catalog.years.origin', async () => {
  const model = (await listPublicVehicleModels(makeId)).find(row=>row.id===modelId || row.modelIds.includes(modelId));
  if (!model) return [];
  const {data,error} = await database().from('vehicle_catalog_model_years').select('model_year')
    .eq('make_id',makeId).in('model_id',model.modelIds).order('model_year',{ascending:false}).limit(501);
  if (error || !data || data.length > 500) throw new Error('Vehicle year lookup unavailable');
  const max = new Date().getFullYear()+2;
  return [...new Set(yearRows.parse(data).map(row=>row.model_year))]
    .filter(year=>Number.isInteger(year)&&year>=1886&&year<=max).sort((a,b)=>b-a);
}), ['public-vehicle-years-library-v1'], {revalidate:3600,tags:['vehicle-catalog-v5']});

return {makes:listPublicVehicleMakes,models:listPublicVehicleModels,years:listPublicVehicleYears};
}
