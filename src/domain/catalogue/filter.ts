import type { CatalogueCategory,CatalogueEntry } from './types';
import { categoryFacetDefinitions,isStorefrontCategoryVisible } from './policy';
import { searchCatalogue } from './search';
import { compareCatalogueFeatured,compareCatalogueVehiclePriority } from './ranking';
const collator=new Intl.Collator('en-NZ',{numeric:true,sensitivity:'base'});
export function filterCatalogueScope(entries:CatalogueEntry[],category:CatalogueCategory,facets:Record<string,string>){
  const allowed=new Set((categoryFacetDefinitions[category]??[]).map(([key])=>key));
  return entries.filter(entry=>isStorefrontCategoryVisible(entry.category)&&(category==='all'||entry.category===category)
    &&Object.entries(facets).every(([key,value])=>!allowed.has(key)||!value||entry.attributes[key]?.includes(value)));
}
export function filterCatalogue(entries:CatalogueEntry[],category:CatalogueCategory,query:string,facets:Record<string,string>){return filterCatalogueScope(searchCatalogue(entries,query),category,facets);}
export function sortCatalogue(entries:CatalogueEntry[],sort:string,vehicleSelected:boolean){
  const priority={fits:0,conditional:1,'not-listed':2,unavailable:3};
  return [...entries].sort((a,b)=>{
    if(vehicleSelected){const fitment=compareCatalogueVehiclePriority(a,b);if(fitment)return fitment;}
    const relevance=(a.searchRank??0)-(b.searchRank??0);if(relevance)return relevance;
    if(sort==='featured'){const featured=compareCatalogueFeatured(a,b,vehicleSelected);if(featured)return featured;}
    else {const fitment=vehicleSelected?priority[a.status??'not-listed']-priority[b.status??'not-listed']:0;if(fitment)return fitment;}
    if(sort==='price-asc'&&a.price!==b.price)return a.price-b.price;
    if(sort==='price-desc'&&a.price!==b.price)return b.price-a.price;
    if(sort==='name-asc'){const name=collator.compare(a.name,b.name);if(name)return name;}
    return Number(b.purchasable)-Number(a.purchasable)||collator.compare(a.sku,b.sku)||collator.compare(a.id,b.id);
  });
}
export function catalogueFacets(entries:CatalogueEntry[],category:CatalogueCategory,selected:Record<string,string>){
  return (categoryFacetDefinitions[category]??[]).map(([key,label])=>{
    const other=Object.fromEntries(Object.entries(selected).filter(([name])=>name!==key));
    const values=[...new Set([...filterCatalogueScope(entries,category,other).flatMap(entry=>entry.attributes[key]??[]),...(selected[key]?[selected[key]]:[])].filter(Boolean))].sort(collator.compare);
    return {key,label,values};
  }).filter(facet=>facet.values.length>1||selected[facet.key]);
}
