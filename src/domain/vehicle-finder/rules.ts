import { groupIdenticalOptions,type VehicleApplication,type VehicleOption,type VehicleContext } from '../vehicle';
import { selectionApplications } from '../fitment';
import type { FinderCatalogue,FinderSelection } from './types';

function optionValue(value: string,options: VehicleOption[]) {
  return options.some(option => option.id === value) ? value : options.length === 1 ? options[0]?.id ?? '' : '';
}

function selectScope(catalogue: FinderCatalogue,selection: FinderSelection,initial: VehicleContext | null) {
  const {applications} = catalogue;
  const code = selection.code.trim().toUpperCase();
  const candidates = code ? applications.filter(app => `${app.seriesName} ${app.engine}`.toUpperCase().split(/[^A-Z0-9]+/).some(token => token === code)) : applications;
  const groups = catalogue.groups.map(group => ({...group,applications:group.applications.filter(app => candidates.some(candidate => candidate.id === app.id))})).filter(group => group.applications.length);
  const isSameVehicle = initial?.makeId === selection.makeId && initial.modelId === selection.modelId && initial.year === selection.year;
  const savedMembers = isSameVehicle && initial ? selectionApplications(applications,initial) : [];
  const initialGroup = savedMembers.length ? groups.find(group => savedMembers.every(app => group.applications.some(member => member.id === app.id))) : undefined;
  const groupId = optionValue(selection.groupId || initialGroup?.id || '',groups);
  return {candidates,groups,savedMembers,groupId,group:groups.find(group => group.id === groupId)};
}

function selectProfessional(applications: VehicleApplication[],selection: FinderSelection,initial?: VehicleApplication) {
  const seriesOptions = groupIdenticalOptions(applications.map(app => ({id:app.seriesId || 'none',name:app.seriesName || 'Not specified'})));
  const seriesId = optionValue(selection.series || seriesOptions.find(option => option.ids.includes(initial?.seriesId || ''))?.id || '',seriesOptions);
  const seriesMembers = applications.filter(app => seriesOptions.find(option => option.id === seriesId)?.ids.includes(app.seriesId || 'none'));
  const engineOptions = [...new Map(seriesMembers.map(app => [app.powertrainId,{id:app.powertrainId,name:app.engine}])).values()];
  const engineId = optionValue(selection.engine || initial?.powertrainId || '',engineOptions);
  const engineMembers = seriesMembers.filter(app => app.powertrainId === engineId);
  const variantOptions = [...new Map(engineMembers.map(app => [app.variantId,{id:app.variantId,name:[app.variantName,
    app.variantName.toLowerCase().includes(app.driveType.toLowerCase()) ? '' : app.driveType].filter(Boolean).join(' · ')}])).values()];
  const variantId = optionValue(selection.variant || initial?.variantId || '',variantOptions);
  return {seriesOptions,seriesId,engineOptions,engineId,variantOptions,variantId,members:engineMembers.filter(app => app.variantId === variantId)};
}

export function deriveFinderSelection(catalogue: FinderCatalogue,selection: FinderSelection,initial: VehicleContext | null,isDetailed: boolean) {
  const scope = selectScope(catalogue,selection,initial);
  const exact = scope.savedMembers.length === 1 ? scope.savedMembers[0] : undefined;
  const professional = selectProfessional(scope.group?.applications ?? catalogue.applications,selection,exact);
  const model = catalogue.models.find(model => model.id === selection.modelId || model.modelIds.includes(selection.modelId));
  return {...scope,...professional,model,selectedMembers:isDetailed ? professional.members : scope.group?.applications ?? []};
}

