import type { VehicleRepository, CatalogQuery, Catalog } from '../../domain/vehicle';
import type { Result } from '../../domain/result';

export function makeVehicleCatalogLookup(repository: Pick<VehicleRepository,'makes'|'models'|'years'>) {
  return async (query: CatalogQuery): Promise<Result<Catalog,'LOOKUP_UNAVAILABLE'>> => {
    try {
      if (query.makeId && query.modelId) return {ok:true,value:{years:await repository.years(query.makeId,query.modelId)}};
      if (query.makeId) return {ok:true,value:{models:await repository.models(query.makeId)}};
      return {ok:true,value:{makes:await repository.makes()}};
    } catch { return {ok:false,error:'LOOKUP_UNAVAILABLE'}; }
  };
}
