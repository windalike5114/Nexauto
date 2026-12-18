import type {Category,Product,ProductAttributes,ProductVariant,WiperSet,WiperRearAddon} from '../storefront';
import type {BulbDetail} from '../bulbs';
export type CheckoutVariantRow = {
  id:string; product_id:string; sku:string; price:string|number; stock:number;
  attributes:Record<string,string|number>; active:boolean; product_name:string; category_slug:string;
};
export interface ProductReader {
  listCategories():Promise<Category[]>;
  listProducts(categorySlug?:string):Promise<Product[]>;
  getProductBySlug(slug:string):Promise<Product|null>;
  getProductAttributes(productId:string):Promise<ProductAttributes>;
  listProductVariants(productId:string):Promise<ProductVariant[]>;
  getVariantsByIds(variantIds:string[]):Promise<CheckoutVariantRow[]>;
}
export interface BulbReader {
  getBulbBySku(sku:string):Promise<BulbDetail|null>;
  listBulbCatalogProducts():Promise<Product[]>;
  listBulbCatalogSkus():Promise<string[]>;
  getBulbCheckoutVariantsBySkus(skus:string[]):Promise<CheckoutVariantRow[]>;
}
export interface WiperReader {
  getWiperSetByLengths(driverLengthIn:number,passengerLengthIn:number):Promise<WiperSet|null>;
  getWiperSetBySku(sku:string):Promise<WiperSet|null>;
  getWiperSetsByIds(ids:string[]):Promise<WiperSet[]>;
  getWiperRearAddonByLength(length:number|null):Promise<WiperRearAddon|null>;
  getWiperRearAddonById(id:string|null|undefined):Promise<WiperRearAddon|null>;
  getWiperRearAddonsByIds(ids:string[]):Promise<WiperRearAddon[]>;
  listWiperSets():Promise<WiperSet[]>;
}
export {buildWiperFrontPairSku,buildWiperFrontSingleSku,isApprovedFrontPair,isApprovedWiperSet,parseWiperFrontPairSku,parseWiperFrontSingleSku,APPROVED_REAR_WIPER_LENGTHS} from './wiper-rules';
