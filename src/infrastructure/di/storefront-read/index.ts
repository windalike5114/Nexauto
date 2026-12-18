import {createSupabaseServerClient} from '../database';
import {inventoryRepository} from '../inventory';
import {commercialAccess} from '../commerce';
import {makeProductReader,makeBulbReader,makeWiperReader} from '../../storefront-read';
function database(){
  const client=createSupabaseServerClient();
  if(!client)throw new Error('Catalogue unavailable.');
  return client;
}
export const productReader=makeProductReader({database,offers:async skus=>{
  const result=await commercialAccess.offers(skus);
  if(!result.ok)throw new Error('Commercial catalogue unavailable.');
  return result.value;
}});
export const bulbReader=makeBulbReader({database});
export const wiperReader=makeWiperReader({database,inventory:inventoryRepository});
export const {listCategories,listProducts,getProductBySlug,getProductAttributes,listProductVariants,getVariantsByIds}=productReader;
export const {getBulbBySku,listBulbCatalogProducts,listBulbCatalogSkus,getBulbCheckoutVariantsBySkus}=bulbReader;
export const {getWiperSetByLengths,getWiperSetBySku,getWiperSetsByIds,getWiperRearAddonByLength,getWiperRearAddonById,getWiperRearAddonsByIds,listWiperSets}=wiperReader;
