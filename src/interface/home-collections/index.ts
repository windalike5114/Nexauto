import { sortCatalogue, type CatalogueEntry } from '../../domain/catalogue';

export function orderHomeCollection<T extends {sku?: string}>(cards: T[], catalogue: CatalogueEntry[]) {
  const ranks = new Map(sortCatalogue(catalogue,'featured',false).map((entry,index) => [entry.sku,index]));
  return [...cards].sort((a,b) => (ranks.get(a.sku ?? '') ?? Infinity) - (ranks.get(b.sku ?? '') ?? Infinity));
}
