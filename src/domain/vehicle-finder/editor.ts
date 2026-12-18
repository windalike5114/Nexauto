import type {VehicleApplication,VehicleContext} from '../vehicle';
import type {FinderCatalogue,FinderSelection,FinderMode} from './types';

export type FinderIntent='browse'|'change'|'refine';
export type FinderAccess='open'|'locked'|'refine';

export function finderAccess(initial:VehicleContext|null,intent:FinderIntent,mode:FinderMode):FinderAccess{
  return !initial||intent==='browse'?'open':mode==='professional'?'refine':'locked';
}

export function canEditFinderField(access:FinderAccess,field:keyof FinderSelection){
  return access==='open'||access==='refine'&&['series','engine','variant'].includes(field);
}

function memberIds(initial:VehicleContext|null){
  return initial?.applicationIds??(initial?.applicationId?[initial.applicationId]:[]);
}

export function constrainFinderCatalogue(catalogue:FinderCatalogue,initial:VehicleContext|null,access:FinderAccess):FinderCatalogue{
  if(access==='open')return catalogue;
  const ids=new Set(memberIds(initial));
  const applications=catalogue.applications.filter(row=>ids.has(row.id));
  const groups=catalogue.groups.map(group=>({...group,applications:group.applications.filter(row=>ids.has(row.id))}))
    .filter(group=>group.applications.length);
  return {...catalogue,applications,groups};
}

export function canSubmitFinderChoice(access:FinderAccess,initial:VehicleContext|null,selection:FinderSelection,members:VehicleApplication[]){
  if(access==='locked')return false;
  if(access==='open')return members.length>0;
  const ids=new Set(memberIds(initial));
  return Boolean(initial&&selection.makeId===initial.makeId&&selection.modelId===initial.modelId&&selection.year===initial.year
    &&selection.groupId===(initial.variantGroup??'')&&!selection.code&&members.length===1&&members.every(row=>ids.has(row.id)));
}
