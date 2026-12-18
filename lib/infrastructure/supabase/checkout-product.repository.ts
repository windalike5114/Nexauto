import type {SupabaseClient} from '@supabase/supabase-js';
import {z} from 'zod';
import type {CheckoutCatalogue,CheckoutProductRepository} from '@/lib/domain/checkout';
import {ProductUnavailableError,trustedVariant,trustedFrontPair,trustedRearBlade,trustedLegacyBulb} from '@/lib/domain/checkout';
import {isVehicleCatalogApplicationId} from '@/lib/domain/shared';
import type {CartItem} from '@/src/domain/storefront';

type Dependencies=CheckoutCatalogue&{database:()=>SupabaseClient};
const applicationsSchema=z.array(z.object({application_id:z.string()}));
const specialProducts=new Set(['wiper_set','wiper_rear_addon','brake_pad','oil_filter','bulb','test_product']);
const ids=(items:CartItem[])=>[...new Set(items.map(item=>item.variantId))];

export function createSupabaseCheckoutProductRepository(deps:Dependencies):CheckoutProductRepository {
  return {loadTrustedCartItems:items=>loadTrustedCartItems(deps,items)};
}

async function loadTrustedCartItems(deps:Dependencies,items:CartItem[]) {
  if(items.some(item=>item.productId==='test_product')&&!deps.allowTestProduct)
    throw new ProductUnavailableError('Checkout test products are disabled.');
  await validateVehicleApplicationReferences(deps,items);
  const standardIds=ids(items.filter(item=>!specialProducts.has(item.productId)));
  const frontIds=ids(items.filter(item=>item.productId==='wiper_set'));
  const rearIds=ids(items.filter(item=>item.productId==='wiper_rear_addon'));
  const [commercial,variants,sets,rears,bulbs]=await Promise.all([
    deps.commercial(items),deps.products.getVariantsByIds(standardIds),
    deps.wipers.getWiperSetsByIds(frontIds),deps.wipers.getWiperRearAddonsByIds(rearIds),
    deps.bulbs.getBulbCheckoutVariantsBySkus(ids(items.filter(item=>item.productId==='bulb'))),
  ]);
  assertComplete(standardIds,variants);assertComplete(frontIds,sets);assertComplete(rearIds,rears);
  return items.map((item,index)=>{
    const offer=commercial.get(index);
    if(offer)return offer;
    if(item.productId==='test_product')return testProduct(item);
    if(item.productId==='bulb')return trustedLegacyBulb(item,bulbs);
    if(item.productId==='wiper_set')return trustedFrontPair(item,sets.find(set=>set.id===item.variantId));
    if(item.productId==='wiper_rear_addon')return trustedRearBlade(item,rears.find(rear=>rear.id===item.variantId));
    return trustedVariant(item,variants.find(variant=>variant.id===item.variantId));
  });
}

function assertComplete(requested:string[],rows:{id:string}[]) {
  const returned=new Set(rows.map(row=>row.id));
  if(returned.size!==requested.length||requested.some(id=>!returned.has(id)))
    throw new ProductUnavailableError('One or more cart items are no longer available.');
}

function testProduct(item:CartItem):CartItem {
  return {...item,name:'NexAutoParts Checkout Test Product',sku:'TEST-001',price:1,
    bundleEligible:false,attributes:{...item.attributes,test_product:'true'}};
}

async function validateVehicleApplicationReferences(deps:Dependencies,items:CartItem[]) {
  if(items.some(item=>typeof item.attributes.vehicle_application_id==='string'&&item.attributes.vehicle_application_id.trim()))
    throw new ProductUnavailableError('Legacy vehicle fitment references are no longer accepted.');
  const canonicalIds=[...new Set(items.map(item=>item.attributes.vehicle_fitment_application_id)
    .filter((id):id is string=>typeof id==='string'&&id.trim().length>0))];
  if(!canonicalIds.length)return;
  if(canonicalIds.some(id=>!isVehicleCatalogApplicationId(id)))
    throw new ProductUnavailableError('Vehicle fitment reference is invalid.');
  const {data,error}=await deps.database()
    .from("vehicle_catalog_applications")
    .select('application_id,vehicle_catalog_wiper_fitments!inner(application_id,fitment_status,wiper_configurations!inner(configuration_status))')
    .in('application_id',canonicalIds)
    .eq("vehicle_catalog_wiper_fitments.fitment_status", "published")
    .eq("vehicle_catalog_wiper_fitments.wiper_configurations.configuration_status", "published");
  if(error)throw error;
  const rows=applicationsSchema.parse(data??[]);
  const found=new Set(rows.map(row=>row.application_id));
  if(rows.length!==found.size||found.size!==canonicalIds.length||canonicalIds.some(id=>!found.has(id)))
    throw new ProductUnavailableError('Vehicle fitment reference is no longer available.');
}
