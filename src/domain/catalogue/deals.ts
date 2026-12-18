import type { CatalogueEntry } from './types';

export function catalogueHasDeal(entry: Pick<CatalogueEntry, 'price' | 'compareAtPrice'>) {
  return Number.isFinite(entry.price) && typeof entry.compareAtPrice === 'number'
    && Number.isFinite(entry.compareAtPrice)
    && Math.round(entry.compareAtPrice * 100) > Math.round(entry.price * 100);
}
