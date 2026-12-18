import {decodeCartSelection} from '../../../interface/commerce-validation';
import {resolveVehicleSelection} from '@/lib/server/resolve-vehicle-selection';
import {loadStorefrontCatalogue,matchStorefrontCatalogue} from '@/src/infrastructure/di/catalogue-data';
import type {CheckoutSelectionRepository} from '@/lib/domain/checkout';
import type {CatalogueEntry} from '@/lib/storefront-catalog';
import {fitmentRepository} from '../fitment';
export const checkoutSelections:CheckoutSelectionRepository={decode:decodeCartSelection,async resolve(context,items){
  const resolved=await resolveVehicleSelection(context);
  if(!resolved)return null;
  const rearEntries:CatalogueEntry[]=items.filter(item=>item.productId==='wiper_rear_addon').map(item=>({id:item.variantId,sku:item.sku,name:item.name,
    category:'wipers',price:item.price,image:'',href:'',purchasable:true,attributes:{rear_length:[String(item.attributes.rear_length)]}}));
  const wipers=items.some(item=>item.category==='wiper')?await fitmentRepository.wipers(resolved.applications.map(application=>application.id)):[];
  return {vehicle:resolved.vehicle,applications:resolved.applications,wipers,entries:await matchStorefrontCatalogue([...(await loadStorefrontCatalogue()),...rearEntries],resolved.vehicle,resolved.applications)};
}};
