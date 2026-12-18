import { selectCataloguePage } from '../../application/catalogue';
import { catalogueVehicleKey,catalogueFilterKey,catalogueCrossReferences,type CatalogueEntry,type CatalogueRequest } from '../../domain/catalogue';
import type { VehicleContext } from '../../domain/vehicle';
import type { CataloguePage,PublicCatalogueEntry } from './types';
import {campaignPrice} from '../../domain/campaign';
import {bulbFitmentPositionLabels} from '../fitment';

function publicEntry(entry:CatalogueEntry,hasVehicle:boolean):PublicCatalogueEntry {
  const vehiclePositions=hasVehicle&&entry.category==='bulbs'&&entry.status==='fits'?bulbFitmentPositionLabels(entry.fitmentPositions):[];
  return {
    id:entry.sku,sku:entry.sku,name:entry.name,category:entry.category,price:entry.price,
    image:entry.image,href:entry.href,purchasable:entry.purchasable,outOfStock:entry.inventoryQuantity===0,attributes:entry.attributes,
    crossReferences:catalogueCrossReferences(entry),
    ...(entry.compareAtPrice!==undefined?{compareAtPrice:entry.compareAtPrice}:{}),
    ...(entry.regularPrice!==undefined?{regularPrice:entry.regularPrice}:{}),
    ...(entry.status?{status:entry.status}:{}),...(entry.condition?{condition:entry.condition}:{}),
    ...(entry.searchMatch?{searchMatch:entry.searchMatch}:{}),
    ...(vehiclePositions.length?{vehiclePositions}:{}),
  };
}
export function buildCataloguePage(entries:CatalogueEntry[],request:CatalogueRequest,vehicle:VehicleContext|null,error=''):CataloguePage {
  const current=entries.map(entry=>({...entry,...campaignPrice(entry)}));
  const result=selectCataloguePage(current,request,Boolean(vehicle));
  if(!result.ok)throw new Error('Catalogue selection failed');
  const {entries:items,...selection}=result.value;
  return {...selection,items:items.map(entry=>publicEntry(entry,Boolean(vehicle))),pageSize:24,
    selectionKey:catalogueVehicleKey(vehicle),filterKey:catalogueFilterKey(request,vehicle),error};
}
