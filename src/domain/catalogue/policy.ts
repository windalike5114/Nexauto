import type { CatalogueCategory,CatalogueRequest } from './types';
import type { VehicleContext } from '../vehicle';
const hidden=new Set(['battery','batteries','suspension','control-arm','control-arms']);
export function isStorefrontCategoryVisible(category:string|undefined){return !hidden.has((category??'').trim().toLowerCase());}
const categories:Array<[CatalogueCategory,string]>=[['all','All Products'],['wipers','Wiper Blades'],['filters','Oil Filters'],['brakes','Brake Pads'],['bulbs','Light Bulbs'],['batteries','Batteries'],['suspension','Control Arms']];
export const catalogueCategories=categories.filter(([category])=>isStorefrontCategoryVisible(category));
export const categoryFacetDefinitions:Partial<Record<CatalogueCategory,Array<[string,string]>>>={
  brakes:[['position','Installation position']],wipers:[['driver_length','Long blade'],['passenger_length','Short blade']],
  filters:[['filter_type','Filter type'],['height_mm','Height (mm)'],['outside_diameter_mm','Outside diameter (mm)'],['thread_size','Thread size']],
  bulbs:[['Bulb model','Bulb type'],['Socket / base','Socket / base'],['Technology','Technology'],['Voltage','Voltage'],['Power','Power']],
  batteries:[['technology','Technology'],['voltage','Voltage'],['code_format','Code format']],
};
export function categoryFromDatabase(category:string):CatalogueCategory{
  const names:Record<string,CatalogueCategory>={wiper:'wipers',filter:'filters','brake-pad':'brakes',bulb:'bulbs',battery:'batteries',suspension:'suspension'};return names[category]??'all';
}
export function readCategory(value?:string):CatalogueCategory{return catalogueCategories.find(([id])=>id===value)?.[0]??'all';}
export const cataloguePageSize=24;
export function catalogueVehicleKey(vehicle:VehicleContext|null){
  if(!vehicle)return '';
  const selection=vehicle.applicationId?[vehicle.applicationId]:[vehicle.variantGroup??'',[...new Set(vehicle.applicationIds??[])].sort()];
  return JSON.stringify([vehicle.makeId,vehicle.modelId,vehicle.year,...selection]);
}
export function catalogueFilterKey(request:Omit<CatalogueRequest,'page'>,vehicle:VehicleContext|null){return JSON.stringify([request.category,request.query,request.sort,request.fit,Boolean(request.dealsOnly),Object.entries(request.facets).sort(([a],[b])=>a.localeCompare(b)),catalogueVehicleKey(vehicle)]);}
