import type {CartItem,WiperSet,WiperRearAddon} from '../storefront';
import {frontWiperAttributes} from '../storefront';
import {sameVehicleContext,type VehicleContext} from '../vehicle';
import {isVehicleCatalogApplicationId} from '../identity';
import {vehicleCartAttributes} from '@/lib/domain/cart';
export type WiperPurchaseSelection={pair:WiperSet;rear:WiperRearAddon|null;includeRear:boolean;rearFits?:boolean;imageUrl:string;
  vehicle:VehicleContext|null;checkedVehicle:VehicleContext|null;status:string;condition?:string};
export function wiperCartLines(input:WiperPurchaseSelection):CartItem[]{
  const {pair,rear,includeRear}=input;
  if(!pair.purchasable||(pair.inventoryQuantity??0)<1||includeRear&&(!rear?.active||(rear.inventoryQuantity??0)<1))return [];
  const matches=sameVehicleContext(input.vehicle,input.checkedVehicle);
  const status=matches?input.status:'unavailable';
  const attributes={...vehicleCartAttributes(input.vehicle,status,input.condition),...applicationReference(input,status)};
  const front:CartItem={productId:'wiper_set',variantId:pair.id,sku:pair.sku,name:pair.name,category:'wiper',qty:1,
    price:pair.price,compareAtPrice:pair.compareAtPrice,regularPrice:pair.regularPrice,imageUrl:input.imageUrl,bundleEligible:pair.setType!=='front_single',bundleCategory:pair.setType==='front_single'?'front-wiper-single':'front-wiper-pair',
    attributes:{...attributes,...frontWiperAttributes(pair)}};
  if(!rear||!includeRear||!matches)return [front];
  return [front,{productId:'wiper_rear_addon',variantId:rear.id,sku:`WPR${rear.rearLengthIn}`,name:rear.name,category:'wiper',
    qty:1,price:rear.price,compareAtPrice:rear.compareAtPrice,regularPrice:rear.regularPrice,imageUrl:input.imageUrl,bundleEligible:false,
    attributes:{...attributes,vehicle_fitment_status:input.rearFits?'fits':'not-listed',rear_length:`${rear.rearLengthIn}"`}}];
}
function applicationReference(input:WiperPurchaseSelection,status:string):CartItem['attributes']{
  const ids=input.vehicle?.applicationIds??(input.vehicle?.applicationId?[input.vehicle.applicationId]:[]);
  const id=ids[0];
  return status==='fits'&&ids.length===1&&isVehicleCatalogApplicationId(id)?{vehicle_fitment_application_id:id}:{};
}
