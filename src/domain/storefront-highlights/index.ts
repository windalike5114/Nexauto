import type {Product, WiperSet} from '../storefront';

export type HighlightIndex = {
  wipers: {id: string; sku: string}[];
  filters: string[];
  brakes: string[];
};
export type StorefrontHighlights = {wiperSets: WiperSet[]; products: Product[]};
export interface CatalogueIndexInvalidator {invalidate(): void | Promise<void>}
export interface StorefrontHighlightRepository {
  index(): Promise<HighlightIndex>;
  wipers(ids: string[]): Promise<WiperSet[]>;
  filters(skus: string[]): Promise<Product[]>;
  brakes(skus: string[]): Promise<Product[]>;
  bulbs(): Promise<Product[]>;
}

const preferred = ['WPFP1824', 'WPFP1622', 'WPFP1626', 'WPFP2024', 'WPFP1826', 'WPFP2022'];
export function highlightWiperIds(index: HighlightIndex, campaign: boolean) {
  if (campaign) return index.wipers.map(row => row.id);
  const ranked = [...index.wipers].sort((a, b) => rank(a.sku) - rank(b.sku));
  return ranked.slice(0, 6).map(row => row.id);
}

type HighlightAvailability = {purchasable?: boolean; inventoryQuantity?: number | null};
export function availableHighlightsFirst<T extends HighlightAvailability>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => availabilityRank(a) - availabilityRank(b));
}
function availabilityRank(item: HighlightAvailability) {
  return Number(item.purchasable === false || item.inventoryQuantity === 0);
}
function rank(sku: string) {
  const position = preferred.indexOf(sku);
  return position < 0 ? preferred.length : position;
}
