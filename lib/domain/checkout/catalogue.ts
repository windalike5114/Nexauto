import type {CartItem} from '@/src/domain/storefront';
import type {ProductReader,BulbReader,WiperReader} from '@/src/domain/storefront-read';
export interface CheckoutCatalogue {
  products:Pick<ProductReader,'getVariantsByIds'>;
  bulbs:Pick<BulbReader,'getBulbCheckoutVariantsBySkus'>;
  wipers:Pick<WiperReader,'getWiperSetsByIds'|'getWiperRearAddonsByIds'>;
  commercial(items:CartItem[]):Promise<Map<number,CartItem>>;
  allowTestProduct:boolean;
}
