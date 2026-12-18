import type { makeVehicleCatalogLookup } from '../../application/vehicle';
import type { VehicleGuard } from './handlers';
import { legacyInput, queryInput, catalogOutput } from './schemas';
import { vehicleApiError } from '../vehicle-security';

export function createLegacyVehicleHandler(kind:'makes'|'models'|'years',lookup:{catalog:ReturnType<typeof makeVehicleCatalogLookup>},guardRequest:VehicleGuard) {
  return async (request: Request) => {
    const guard=await guardRequest(request);
    if(guard.response)return guard.response;
    const respond=(body:unknown)=>Response.json({ok:true,data:body},{headers:guard.headers});
    const raw=queryInput(new URL(request.url).searchParams);
    const parsed=legacyInput[kind].safeParse(raw.success?raw.data:null);
    if(!parsed.success)return vehicleApiError('INVALID_PARAMETERS','Valid vehicle lookup parameters are required.',400,guard.headers);
    const query=parsed.data;
    const input='makeId' in query?{makeId:query.makeId,...('modelId' in query?{modelId:query.modelId}:{})}:{};
    const result=await lookup.catalog(input);
    if(!result.ok)return vehicleApiError('LOOKUP_UNAVAILABLE','Could not load vehicle catalogue.',500,guard.headers);
    const output=catalogOutput.safeParse(result.value);
    if(!output.success)return vehicleApiError('LOOKUP_UNAVAILABLE','Could not load vehicle catalogue.',500,guard.headers);
    return respond(output.data);
  };
}
