import type { CommercialProduct } from '../../domain/commerce';
import { commercialRows } from './schemas';

export function parseCommercialRows(raw: unknown): CommercialProduct[] {
  return commercialRows.parse(raw).map(row => {
    if (row.product_id !== row.products.id) throw new Error('Product identity mismatch');
    if ((row.sku.startsWith('NOF') ? 'filter' : 'brake-pad') !== row.products.category_slug) throw new Error('Product category mismatch');
    return {
      productId: row.product_id, variantId: row.id, sku: row.sku, category: row.products.category_slug,
      name: row.products.name, price: row.price, stock: row.stock, attributes:row.attributes,
      productActive: row.products.active, variantActive: row.active, visibilityStatus: row.products.visibility_status,
      contentStatus: row.products.content_status, commerceStatus: row.products.commerce_status, checkoutEnabled: row.products.checkout_enabled,
    };
  });
}

