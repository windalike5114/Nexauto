export type CatalogueCategory='all'|'wipers'|'filters'|'brakes'|'bulbs'|'batteries'|'suspension';
export type CatalogueReference={value:string;kind:'oe'|'supplier'|'cross-reference'|'alias';source:string};
export type SearchMatch={kind:CatalogueReference['kind']|'sku'|'prefix';value:string;source:string};
export type CatalogueIndex={sku:string;text:string;references:Array<CatalogueReference&{key:string}>};
export type CatalogueEntry={id:string;productId?:string;variantId?:string;sku:string;name:string;category:CatalogueCategory;price:number;compareAtPrice?:number|null;regularPrice?:number;image:string;href:string;purchasable:boolean;inventoryQuantity?:number;attributes:Record<string,string[]>;crossReferences?:string[];
  matchedApplicationIds?:string[];fitmentPositions?:string[];popularity?:CataloguePopularity;status?:'fits'|'conditional'|'not-listed'|'unavailable';condition?:string;searchReferences?:CatalogueReference[];searchIndex?:CatalogueIndex;searchRank?:number;searchMatch?:SearchMatch};
export type CataloguePopularity={sku:string;paidQuantity:number;visitors:number};
export type CatalogueRequest={category:CatalogueCategory;query:string;sort:'featured'|'price-asc'|'price-desc'|'name-asc';fit:boolean;dealsOnly?:boolean;facets:Record<string,string>;page:number};
export type CatalogueSelection={entries:CatalogueEntry[];total:number;page:number;counts:Partial<Record<CatalogueCategory,number>>;facets:Array<{key:string;label:string;values:string[]}>};
