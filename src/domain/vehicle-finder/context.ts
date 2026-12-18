import type { VehicleApplication,VehicleContext } from '../vehicle';
import { groupFriendlyApplications,sharedVehicleDetails } from '../fitment';
import type { FinderCatalogue,FinderSelection } from './types';

export function finderVehicleContext(catalogue:FinderCatalogue,selection:FinderSelection,members:VehicleApplication[]):VehicleContext|null {
  const make=catalogue.makes.find(make=>make.id===selection.makeId);
  const model=catalogue.models.find(model=>model.modelIds.includes(selection.modelId));
  const ids=new Set(members.map(member=>member.id));
  const selected=catalogue.applications.filter(app=>ids.has(app.id));
  if(!make||!model||!members.length||ids.size!==members.length||selected.length!==members.length
    ||!catalogue.years.includes(Number(selection.year)))return null;
  const exact=selected.length===1?selected[0]:undefined;
  const group=catalogue.groups.find(group=>selected.every(app=>group.applications.some(member=>member.id===app.id)));
  if(!exact&&(!group||(selection.groupId&&selection.groupId!==group.id)))return null;
  const versionLabel=exact?groupFriendlyApplications(selected)[0]?.name??exact.variantName:group?.name;
  return {makeId:make.id,modelId:selection.modelId,year:selection.year,make:make.name,model:model.name,
    versionLabel,bodyConfiguration:versionLabel,variantGroup:exact?undefined:group?.id,
    applicationId:exact?.id,applicationIds:selected.map(app=>app.id).sort(),
    generationId:exact?.seriesId??undefined,variantId:exact?.variantId,...sharedVehicleDetails(selected)};
}
