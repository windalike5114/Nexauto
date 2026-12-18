import type { CommercialOffer, CommercialCartLine } from '../../domain/commerce';
import {campaignPrice} from '../../domain/campaign';

export function trustedCommercialLine(line: CommercialCartLine, offer: CommercialOffer) {
  const current=campaignPrice(offer);
  return {
    productId: offer.productId, variantId: offer.variantId, sku: offer.sku, name: offer.name,
    category: offer.category, qty: line.qty, price: current.price, compareAtPrice:current.compareAtPrice,regularPrice:current.regularPrice, bundleEligible: false,
    attributes: Object.fromEntries(Object.entries(offer.attributes).flatMap(([key, value]) => typeof value === 'boolean' ? [] : [[key, value]])),
  };
}
