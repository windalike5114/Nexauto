import type { SupabaseClient } from '@supabase/supabase-js';
import type { CommercialProductRepository } from '../../domain/commerce';
import { parseCommercialRows } from './rows';

const projection = 'id,product_id,sku,price,stock,attributes,active,products!inner(id,name,category_slug,active,visibility_status,content_status,commerce_status,checkout_enabled)';
export function makeCommercialRepository(database: () => SupabaseClient): CommercialProductRepository {
  return {
    async find(identity) {
      const skus = [...new Set(identity.skus)], ids = [...new Set(identity.variantIds)];
      if (!skus.length && !ids.length) return [];
      if (skus.length > 500 || ids.length > 100) throw new Error('Commercial lookup exceeds limit');
      const base = () => database().from('product_variants').select(projection).in('products.category_slug', ['filter', 'brake-pad']);
      const results = await Promise.all([
        skus.length ? base().in('sku', skus).limit(501) : null,
        ids.length ? base().in('id', ids).limit(501) : null,
      ]);
      const rows = results.flatMap(result => {
        if (result?.error) throw new Error('Commercial lookup unavailable');
        return result?.data ?? [];
      });
      const products = parseCommercialRows(rows);
      return [...new Map(products.map(product => [product.variantId, product])).values()];
    },
  };
}
