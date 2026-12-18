import type { CommercialOffer } from '../../domain/commerce';
export type CommercialState = ReturnType<typeof commercialPresentation>['commercial'];

export function commercialPresentation(offer: CommercialOffer) {
  return {
    product: {
      id: offer.productId, price: offer.price, ...(offer.regularPrice!==undefined?{compareAtPrice:offer.compareAtPrice,regularPrice:offer.regularPrice,discountPercent:offer.discountPercent}:{}), active: offer.productActive,
      visibilityStatus: offer.visibilityStatus, contentStatus: offer.contentStatus,
      commerceStatus: offer.commerceStatus, checkoutEnabled: offer.checkoutEnabled, purchasable: offer.purchasable,
    },
    variant: { id: offer.variantId, productId: offer.productId, sku: offer.sku, price: offer.price, ...(offer.regularPrice!==undefined?{compareAtPrice:offer.compareAtPrice,regularPrice:offer.regularPrice,discountPercent:offer.discountPercent}:{}),
      stock: offer.stock, active: offer.variantActive },
    commercial: { purchasable: offer.purchasable, reason: offer.reason, maxQuantity: offer.maxQuantity, inventoryQuantity: offer.inventoryQuantity },
  };
}

export function commercialAvailability(offer: { purchasable: boolean }) {
  if (!offer.purchasable) return 'https://schema.org/OutOfStock';
  return 'https://schema.org/InStock';
}
