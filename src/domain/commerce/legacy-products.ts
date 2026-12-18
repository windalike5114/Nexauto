import type {CommercialOffer} from './entity';

export type LegacyProductReference={sku:string;slug:string};
export interface LegacyProductReferences {findSku(slug:string):string|null}

export function legacyProductSku(slug:string,references:readonly LegacyProductReference[]){
  const matches=references.filter(row=>row.slug===slug.toLowerCase());
  return matches.length===1?matches[0]?.sku??null:null;
}

export function isPublicCommercialOffer(offer:CommercialOffer){
  return offer.productActive&&offer.visibilityStatus==='public';
}
