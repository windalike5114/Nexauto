import 'server-only';
import {unstable_cache, revalidateTag} from 'next/cache';
import {makeReadStorefrontHighlights} from '../../../application/storefront-highlights';
import {makeHighlightIndex} from '../../storefront-highlights';
import {serviceDatabase} from '../database';
import {listProducts, listBulbCatalogProducts, getWiperSetsByIds} from '../storefront-read';
import {listOilFilterCatalogProducts} from '@/lib/queries/oil-filter-catalog';
import {listBrakePadCatalogProducts} from '@/lib/queries/brake-pad-catalog';

const indexTag = 'storefront-highlight-index-v1';
// Cache selection identities only. Prices, visibility, inventory and campaign rules remain live.
const readIndex = unstable_cache(makeHighlightIndex(serviceDatabase), [indexTag], {
  revalidate: 600,
  tags: [indexTag],
});
export const readStorefrontHighlights = makeReadStorefrontHighlights({
  index: readIndex,
  wipers: getWiperSetsByIds,
  filters: listOilFilterCatalogProducts,
  brakes: listBrakePadCatalogProducts,
  async bulbs() {
    const [legacy, catalogue] = await Promise.all([listProducts('bulb'), listBulbCatalogProducts()]);
    return [...new Map([...legacy, ...catalogue].map(item => [item.id,item])).values()];
  },
});
export function invalidateStorefrontHighlights() {
  revalidateTag(indexTag);
}
