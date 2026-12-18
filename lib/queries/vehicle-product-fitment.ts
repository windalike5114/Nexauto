import type { Product } from '@/src/domain/storefront';
import { listProducts } from '@/src/infrastructure/di/storefront-read';
import { resolveVehicleSelection } from '@/lib/server/resolve-vehicle-selection';
import { loadStorefrontCatalogue, matchStorefrontCatalogue } from '@/src/infrastructure/di/catalogue-data';
import { getCommercialOffer } from './commercial-products';
import { categoryFromDatabase } from '@/src/domain/catalogue';
import brakeMetadata from '@/data/brake-pads/catalog.json';
export type ProductVehicleFitmentStatus = 'fits' | 'conditional' | 'not-listed' | 'unavailable';
type VehicleSelection = { makeId:string;modelId:string;year:number;applicationId?:string;applicationIds?:string[];variantGroup?:string };
async function matchedEntries(selection:VehicleSelection) {
  const resolved = await resolveVehicleSelection({...selection,year:String(selection.year),make:'',model:''});
  if (!resolved) return null;
  return matchStorefrontCatalogue(await loadStorefrontCatalogue(),resolved.vehicle,resolved.applications);
}
export async function listProductsForVehicle(categorySlug:string,selection:VehicleSelection):Promise<Product[]> {
  return (await listAllProductsForVehicle(selection)).filter(product=>product.category===categorySlug);
}
export async function listAllProductsForVehicle(selection:VehicleSelection):Promise<Product[]> {
  const entries=await matchedEntries(selection); if(!entries)return [];
  const ids=new Set(entries.filter(entry=>entry.status==='fits').map(entry=>entry.productId));
  return (await listProducts()).filter(product=>ids.has(product.id));
}
export async function getProductFitmentStatusForVehicle(sku:string,selection:VehicleSelection):Promise<ProductVehicleFitmentStatus> {
  return (await getProductFitmentForVehicle(sku,selection)).status;
}
export async function getProductFitmentForVehicle(sku:string,selection:VehicleSelection):Promise<{status:ProductVehicleFitmentStatus;condition?:string}> {
  try {
    const [resolved,offer]=await Promise.all([resolveVehicleSelection({...selection,year:String(selection.year),make:'',model:''}),getCommercialOffer(sku)]);
    if(!resolved||!offer)return {status:'not-listed'};
    const position=brakeMetadata.find(row=>row.sku===offer.sku)?.position;
    const [entry]=await matchStorefrontCatalogue([{id:offer.variantId,productId:offer.productId,variantId:offer.variantId,sku:offer.sku,name:offer.name,
      category:categoryFromDatabase(offer.category),price:offer.price,image:'',href:'',purchasable:offer.purchasable,attributes:position?{position:[position]}:{}}],resolved.vehicle,resolved.applications);
    return {status:entry?.status??'not-listed',condition:entry?.condition};
  }
  catch { return {status:'unavailable'}; }
}
