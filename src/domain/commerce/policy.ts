import type { CommercialProduct, CommercialOffer, CommercialCartLine } from './entity';
import {campaignPrice,campaignState} from '../campaign';

export function commercialOffer(product: CommercialProduct, now = Date.now()): CommercialOffer {
  const inventoryQuantity = product.stock;
  const maxQuantity = Math.min(99, product.stock);
  const reason = !product.productActive || !product.variantActive || product.visibilityStatus !== 'public' || product.contentStatus !== 'approved'
    ? 'not-published' : product.commerceStatus !== 'active' || !product.checkoutEnabled || product.price <= 0 ? 'ordering-disabled'
    : maxQuantity <= 0 ? 'out-of-stock' : 'available';
  return { ...product, ...(campaignState(now).active ? campaignPrice(product,now) : {}), purchasable: reason === 'available', reason, inventoryQuantity, maxQuantity };
}

export function matchesCommercialIdentity(line: CommercialCartLine, product: CommercialProduct) {
  const legacyType = product.category === 'filter' ? 'oil_filter' : 'brake_pad';
  return (line.productId === legacyType && line.variantId === product.sku)
    || (line.productId === product.productId && line.variantId === product.variantId);
}

export function canonicalCommercialSku(value: string) {
  const key = value.trim().toUpperCase().replace(/^BRAKE-PAD-/i, '').replace(/[^A-Z0-9]/g, '');
  return key.replace(/^(DB(?:1405|1849|2193))W$/, '$1');
}

export function isManagedSku(sku: string) { return /^(?:NBP|NOF)\d{4}$/.test(sku); }

export function resolveCommercialAlias<T extends {sku:string;supplierRef:string}>(value: string, rows: readonly T[]) {
  let decoded: string;
  try { decoded = decodeURIComponent(value); } catch { return null; }
  const key = canonicalCommercialSku(decoded);
  const exact = rows.filter(row => canonicalCommercialSku(row.sku) === key);
  if (exact.length) return exact.length === 1 ? exact[0] ?? null : null;
  const aliases = rows.filter(row => canonicalCommercialSku(row.supplierRef) === key);
  return aliases.length === 1 ? aliases[0] ?? null : null;
}
