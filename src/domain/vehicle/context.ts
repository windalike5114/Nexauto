export type VehicleContext = {
  makeId:string;modelId:string;year:string;make:string;model:string;
  applicationId?:string;applicationIds?:string[];generationId?:string;variantId?:string;
  variantName?:string;chassis?:string;bodyConfiguration?:string;engine?:string;variantGroup?:string;versionLabel?:string;
};
export type VehicleBootstrap = {status:'valid'|'missing'|'invalid'|'unavailable';vehicle:VehicleContext|null;savedVehicle:VehicleContext|null};
export function isCompleteVehicleContext(context:VehicleContext|null|undefined):context is VehicleContext & {applicationId:string} {
  if(!context||![context.makeId,context.modelId,context.year,context.make,context.model,context.applicationId].every(value=>typeof value==='string'&&value.trim()))return false;
  if(context.applicationIds!==undefined&&(!Array.isArray(context.applicationIds)||context.applicationIds.some(value=>typeof value!=='string'||!value)))return false;
  const year=Number(context.year),ids=[...new Set(context.applicationIds??[context.applicationId])];
  return /^\d{4}$/.test(context.year)&&Number.isInteger(year)&&year>=1886&&year<=2100&&ids.length===1&&ids[0]===context.applicationId;
}
export function globalVehicleContext(context:VehicleContext|null):VehicleContext|null {
  if(isCompleteVehicleContext(context))return {...context,variantGroup:undefined,applicationIds:[context.applicationId]};
  return isQuickVehicleContext(context)?{...context,applicationIds:[...context.applicationIds].sort(),generationId:undefined,variantId:undefined}:null;
}
export function isQuickVehicleContext(context:VehicleContext|null|undefined):context is VehicleContext & {variantGroup:string;applicationIds:string[]} {
  if(!context||context.applicationId!==undefined||![context.makeId,context.modelId,context.year,context.make,context.model,context.variantGroup]
    .every(value=>typeof value==='string'&&value.trim()))return false;
  const ids=context.applicationIds,year=Number(context.year);
  return /^\d{4}$/.test(context.year)&&year>=1886&&year<=2100&&Array.isArray(ids)&&ids.length>0&&ids.length<=500
    &&ids.every(id=>typeof id==='string'&&id.trim())&&new Set(ids).size===ids.length;
}
export function sameVehicleContext(a:VehicleContext|null,b:VehicleContext|null) {
  if(a===b)return true;
  if(!a||!b||a.makeId!==b.makeId||a.modelId!==b.modelId||a.year!==b.year)return false;
  if(a.applicationId||b.applicationId)return Boolean(a.applicationId&&a.applicationId===b.applicationId);
  return isQuickVehicleContext(a)&&isQuickVehicleContext(b)&&a.variantGroup===b.variantGroup
    &&JSON.stringify([...a.applicationIds].sort())===JSON.stringify([...b.applicationIds].sort());
}
export function isCanonicalVehicleContext(context:VehicleContext){
  if(!/^mk_[a-f0-9]{20}$/.test(context.makeId)||!/^md_[a-f0-9]{20}$/.test(context.modelId))return false;
  return context.applicationId?isCompleteVehicleContext(context)&&/^ap_[a-f0-9]{20}$/.test(context.applicationId)
    :isQuickVehicleContext(context)&&context.applicationIds.every(id=>/^ap_[a-f0-9]{20}$/.test(id));
}
export function vehicleContextLabel(vehicle:VehicleContext){return [vehicle.year,vehicle.make,vehicle.model].filter(Boolean).join(' ');}
export function vehicleContextDetails(vehicle:VehicleContext){return [...new Set([vehicle.chassis,vehicle.engine,vehicle.variantName||vehicle.versionLabel||vehicle.bodyConfiguration].filter(Boolean))].join(' · ');}
