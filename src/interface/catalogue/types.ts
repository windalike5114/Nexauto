import type { CatalogueEntry, CatalogueSelection } from '../../domain/catalogue';

export type PublicCatalogueEntry = Pick<CatalogueEntry,
  'sku'|'name'|'category'|'price'|'compareAtPrice'|'regularPrice'|'image'|'href'|'purchasable'|'attributes'|'status'|'condition'|'searchMatch'
> & { id: string; outOfStock: boolean; crossReferences:string[]; vehiclePositions?:string[] };
export type CataloguePage = Omit<CatalogueSelection, 'entries'> & {
  items: PublicCatalogueEntry[];
  pageSize: 24;
  selectionKey: string;
  filterKey: string;
  error: string;
};
