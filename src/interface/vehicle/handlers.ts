import type { makeVehicleLookup } from '../../application/vehicle';
import { catalogInput, applicationsInput, queryInput, catalogOutput, applicationsOutput, applicationGroupsOutput } from './schemas';
import { groupFriendlyApplications } from '../../domain/fitment';
import { vehicleApiError } from '../vehicle-security';

export type VehicleGuard = (request: Request) => Promise<{ headers: Headers; response: Response | null }>;
type Lookup = ReturnType<typeof makeVehicleLookup>;

function json(body: unknown, headers: Headers, status = 200) {
  return Response.json({ ok: true, data: body }, { status, headers });
}
function failure(error: string, headers: Headers, applications: boolean) {
  if (error === 'SELECTION_TOO_BROAD') return vehicleApiError(error, 'Please refine this vehicle selection.', 422, headers);
  return vehicleApiError('LOOKUP_UNAVAILABLE', applications ? 'Could not load vehicle configurations.' : 'Could not load vehicle catalogue.', 500, headers);
}

export function createCatalogHandler(lookup: Lookup, guardRequest: VehicleGuard) {
  return async (request: Request) => {
    const guard = await guardRequest(request);
    if (guard.response) return guard.response;
    const raw = queryInput(new URL(request.url).searchParams);
    const parsed = catalogInput().safeParse(raw.success ? raw.data : null);
    if (!parsed.success) return vehicleApiError('INVALID_PARAMETERS', 'Valid vehicle lookup parameters are required.', 400, guard.headers);
    const result = await lookup.catalog(parsed.data);
    if (!result.ok) return failure(result.error, guard.headers, false);
    const output = catalogOutput.safeParse(result.value);
    if (!output.success) return failure('LOOKUP_UNAVAILABLE', guard.headers, false);
    return json(output.data, guard.headers);
  };
}

export function createApplicationsHandler(lookup: Lookup, guardRequest: VehicleGuard, currentYear = () => new Date().getFullYear()) {
  return async (request: Request) => {
    const guard = await guardRequest(request);
    if (guard.response) return guard.response;
    const params = new URL(request.url).searchParams;
    params.delete('token');
    const raw = queryInput(params);
    const parsed = applicationsInput(currentYear()).safeParse(raw.success ? raw.data : null);
    if (!parsed.success) return vehicleApiError('INVALID_PARAMETERS', 'A valid makeId, modelId and year are required.', 400, guard.headers);
    const result = await lookup.applications(parsed.data);
    if (!result.ok) return failure(result.error, guard.headers, true);
    const output = applicationsOutput.safeParse(result.value);
    if (!output.success) return failure('LOOKUP_UNAVAILABLE', guard.headers, true);
    const groups = groupFriendlyApplications(output.data.applications).map(group => ({ id:group.id,name:group.name,applicationIds:group.applications.map(app=>app.id) }));
    return json({ ...output.data, groups:applicationGroupsOutput.parse(groups) }, guard.headers);
  };
}
