import 'server-only';
import { readStoredVehicleContext, resolveVehicleSelection } from '../vehicle-selection';
import { fitmentAccess } from '../fitment';
import { getProductFitmentForVehicle } from '@/lib/queries/vehicle-product-fitment';
import type { ProductDetailRepository } from '../../../domain/product-detail';
import { makeProductDetailReader, makeReadProductFitmentContext } from '../../../application/product-detail';
import { makeProductVehicleView } from '../../../interface/product-detail';

const productDetailRepository:ProductDetailRepository={
  vehicle:readStoredVehicleContext,
  compatibility:(sku,vehicle)=>getProductFitmentForVehicle(sku,{
    makeId:vehicle.makeId,modelId:vehicle.modelId,year:Number(vehicle.year),
    applicationId:vehicle.applicationId,applicationIds:vehicle.applicationIds,variantGroup:vehicle.variantGroup,
  }),
};
export const readProductVehicleView=makeProductVehicleView(makeProductDetailReader(productDetailRepository));

export const readBulbVehicleView=makeProductVehicleView(makeReadProductFitmentContext({
  vehicle:readStoredVehicleContext,
  async applicationIds(vehicle){
    const selection=await resolveVehicleSelection(vehicle);
    if(!selection)throw new Error('Vehicle selection unavailable');
    return selection.applications.map(application=>application.id);
  },
  async fitment(ids,product){
    const [decision]=await fitmentAccess(ids,[product]);
    if(!decision)throw new Error('Product fitment unavailable');
    return decision;
  },
}));
