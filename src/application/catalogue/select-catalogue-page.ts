import { catalogueCategories, catalogueFacets, searchCatalogue, filterCatalogueScope, sortCatalogue, cataloguePageSize, isStorefrontCategoryVisible, catalogueHasDeal, type CatalogueEntry, type CatalogueRequest, type CatalogueSelection } from '../../domain/catalogue';
import type { Result } from '../../domain/result';
export function selectCataloguePage(entries: CatalogueEntry[], request: CatalogueRequest, hasVehicle: boolean): Result<CatalogueSelection, never> {
    const eligible = entries.filter(entry => isStorefrontCategoryVisible(entry.category)
      && (!request.dealsOnly || catalogueHasDeal(entry))
      && (!request.fit || (entry.purchasable||entry.inventoryQuantity===0) && entry.status === 'fits'));
    const searched = searchCatalogue(eligible, request.query), filtered = filterCatalogueScope(searched, request.category, request.facets);
    const sorted = sortCatalogue(filtered, request.sort, hasVehicle), page = Math.min(request.page, Math.max(1, Math.ceil(sorted.length / cataloguePageSize)));
    return { ok: true, value: { entries: sorted.slice((page - 1) * cataloguePageSize, page * cataloguePageSize), total: sorted.length, page,
            counts: Object.fromEntries(catalogueCategories.map(([id]) => [id, searched.filter(entry => id === 'all' || entry.category === id).length])),
            facets: catalogueFacets(searched, request.category, request.facets) } };
}
