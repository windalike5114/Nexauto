import type {CartItem} from '@/src/domain/storefront';
import {vehicleCartAttributes} from '@/lib/domain/cart';
import {ProductUnavailableError,type CheckoutSelectionRepository,type ResolvedCheckoutSelection,type VerifiedCheckoutSelection} from '@/lib/domain/checkout';
import {snapshotOrderVehicle} from '@/src/domain/order-vehicle';
import {snapshotWiperConnectors} from '@/src/domain/checkout';
import type {Result} from '@/src/domain/result';
const unlisted={vehicle_fitment_status:'not-listed',vehicle_fitment_condition:'',vehicle_application_id:'',vehicle_fitment_application_id:'',
  vehicle_series:'',vehicle_engine:'',vehicle_variant:''};
export async function validateCatalogueSelections(items:CartItem[],repository:CheckoutSelectionRepository):Promise<Result<Map<number,VerifiedCheckoutSelection>,ProductUnavailableError>>{
  const result=new Map<number,VerifiedCheckoutSelection>(),checked=new Map<string,Promise<ResolvedCheckoutSelection|null>>();
  try{
    for(const [index,item] of items.entries()){
      const raw=item.attributes.vehicle_selection;
      if(raw===undefined){result.set(index,{attributes:{...unlisted},vehicleSnapshot:null,wiperSnapshot:snapshotWiperConnectors(item.sku,[],[])});continue;}
      const context=repository.decode(raw);
      if(typeof raw!=='string'||!context)return {ok:false,error:new ProductUnavailableError('Please select the vehicle again.')};
      if(context.variantGroup&&!context.applicationIds?.length&&!context.applicationId)return {ok:false,error:new ProductUnavailableError('Vehicle details have changed. Please select the vehicle again.')};
      let pending=checked.get(raw);
      if(!pending){pending=repository.resolve(context,items);checked.set(raw,pending);}
      const validated=await pending;
      if(!validated||!validated.applications.length)return {ok:false,error:new ProductUnavailableError('Vehicle details have changed. Please select the vehicle again.')};
      result.set(index,verifiedSelection(item,validated));
    }
    return {ok:true,value:result};
  }catch{return {ok:false,error:new ProductUnavailableError('Vehicle fitment could not be verified.')};}
}

function verifiedSelection(item:CartItem,validated:ResolvedCheckoutSelection):VerifiedCheckoutSelection {
  const match=validated.entries.find(entry=>entry.sku===item.sku);
  const snapshot=snapshotOrderVehicle(validated.vehicle,validated.applications);
  return {attributes:{...vehicleCartAttributes(validated.vehicle,match?.status??'not-listed',match?.condition),vehicle_application_id:'',
    vehicle_fitment_application_id:item.category==='wiper'&&match?.status==='fits'?validated.vehicle.applicationId??'':'',
    vehicle_series:snapshot.series??'',vehicle_engine:snapshot.engine??'',vehicle_variant:snapshot.variant??''},vehicleSnapshot:snapshot,
    wiperSnapshot:snapshotWiperConnectors(item.sku,validated.applications.map(application=>application.id),validated.wipers??[])};
}
