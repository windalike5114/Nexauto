import type { CommercialProduct, CommercialCartLine, CommercialIdentity } from './entity';
import { commercialOffer, matchesCommercialIdentity, isManagedSku } from './policy';

export function cartLookupIdentity(lines: CommercialCartLine[]): CommercialIdentity {
  return {
    skus: lines.filter(l => ['oil_filter', 'brake_pad'].includes(l.productId)).map(l => l.variantId),
    variantIds: lines.filter(l => /^[a-f0-9]{8}-[a-f0-9-]{27}$/i.test(l.variantId)).map(l => l.variantId),
  };
}
export function evaluateCommercialCart(lines: CommercialCartLine[], products: CommercialProduct[]) {
  return lines.map((line, index) => {
    const product = products.find(p => p.variantId === line.variantId || p.sku === line.variantId);
    const managed = Boolean(product) || ['oil_filter','brake_pad'].includes(line.productId) || isManagedSku(line.sku ?? '');
    const offer = product && matchesCommercialIdentity(line, product) ? commercialOffer(product) : null;
    const total = product ? lines.filter(other => matchesCommercialIdentity(other, product)).reduce((sum, other) => sum + other.qty, 0) : 0;
    const available = Boolean(offer?.purchasable && Number.isSafeInteger(line.qty) && line.qty >= 1 && line.qty <= offer.maxQuantity && total <= offer.inventoryQuantity);
    return { index, managed, offer, available };
  });
}
