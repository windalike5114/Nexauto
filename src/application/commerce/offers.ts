import { commercialOffer, cartLookupIdentity, evaluateCommercialCart, type CommercialProductRepository, type CommercialOffer, type CommercialCartLine } from '../../domain/commerce';
import type { Result } from '../../domain/result';

export type CommerceError = 'CATALOGUE_UNAVAILABLE' | 'MAPPING_CONFLICT' | 'PRODUCT_UNAVAILABLE';

export function makeCommercialAccess(repository: CommercialProductRepository) {
  async function refresh(lines: CommercialCartLine[]): Promise<Result<ReturnType<typeof evaluateCommercialCart>, CommerceError>> {
    try {
      const products = await repository.find(cartLookupIdentity(lines));
      if (new Set(products.map(p => p.sku)).size !== products.length) return { ok: false, error: 'MAPPING_CONFLICT' };
      return { ok: true, value: evaluateCommercialCart(lines, products) };
    } catch { return { ok: false, error: 'CATALOGUE_UNAVAILABLE' }; }
  }
  return {
    refresh,
    async offers(skus: string[]): Promise<Result<CommercialOffer[], CommerceError>> {
      try {
        const products = await repository.find({ skus: [...new Set(skus)], variantIds: [] });
        if (new Set(products.map(p => p.sku)).size !== products.length) return { ok: false, error: 'MAPPING_CONFLICT' };
        return { ok: true, value: products.map(commercialOffer) };
      } catch { return { ok: false, error: 'CATALOGUE_UNAVAILABLE' }; }
    },
    async cart(lines: CommercialCartLine[]): Promise<Result<Map<number, CommercialOffer>, CommerceError>> {
      const result = await refresh(lines);
      if (!result.ok) return result;
      const offers = new Map<number, CommercialOffer>();
      for (const state of result.value) {
        if (state.managed && !state.available) return { ok: false, error: 'PRODUCT_UNAVAILABLE' };
        if (state.offer) offers.set(state.index, state.offer);
      }
      return { ok: true, value: offers };
    },
  };
}
