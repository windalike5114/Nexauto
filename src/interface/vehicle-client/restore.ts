import { globalVehicleContext,isCanonicalVehicleContext,type VehicleContext } from '../../domain/vehicle';
import { selectionApplications,sharedVehicleDetails,groupFriendlyApplications } from '../../domain/fitment';
import { makesPayload,modelsPayload,applicationsPayload,makeVehicleLookupClient,vehicleLookupClient } from './requests';
export async function restoreVehicleContext(context:VehicleContext,client:ReturnType<typeof makeVehicleLookupClient>=vehicleLookupClient){
  if(!isCanonicalVehicleContext(context))return null;
  const query=new URLSearchParams({makeId:context.makeId,modelId:context.modelId,year:context.year,catalog:'friendly-20261027'});
  const [makes,models,applications]=await Promise.all([
    client.load('/api/vehicles/makes',makesPayload),client.load(`/api/vehicles/models?makeId=${encodeURIComponent(context.makeId)}`,modelsPayload),
    client.load(`/api/vehicles/applications?${query}`,applicationsPayload),
  ]);
  const make=makes.makes.find(make=>make.id===context.makeId),model=models.models.find(model=>model.modelIds.includes(context.modelId));
  const members=selectionApplications(applications.applications,context),exact=members.length===1?members[0]:undefined;
  if(!make||!model||!members.length)return null;
  const group=groupFriendlyApplications(applications.applications).find(group=>group.id===context.variantGroup);
  const version=exact?groupFriendlyApplications([exact])[0]?.name:group?.name;
  return globalVehicleContext({makeId:make.id,modelId:context.modelId,year:context.year,make:make.name,model:model.name,
    applicationId:exact?.id,applicationIds:members.map(app=>app.id),variantGroup:exact?undefined:group?.id,
    generationId:exact?.seriesId??undefined,variantId:exact?.variantId,...sharedVehicleDetails(members),
    versionLabel:version,bodyConfiguration:version});
}
