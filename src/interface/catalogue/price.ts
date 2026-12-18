import type {PublicCatalogueEntry} from './types';
export function cataloguePriceLabel(entry:Pick<PublicCatalogueEntry,'purchasable'|'price'|'outOfStock'>){
  if(!entry.purchasable&&!entry.outOfStock)return 'Preview';
  return entry.price>0?new Intl.NumberFormat('en-NZ',{style:'currency',currency:'NZD'}).format(entry.price):'Enquire';
}

export function catalogueComparePriceLabel(entry:Pick<PublicCatalogueEntry,'price'|'compareAtPrice'|'purchasable'|'outOfStock'>){
  const reference=entry.compareAtPrice;
  if((!entry.purchasable&&!entry.outOfStock)||entry.price<=0||!reference||!Number.isFinite(reference)||reference<=entry.price)return null;
  return new Intl.NumberFormat('en-NZ',{style:'currency',currency:'NZD'}).format(reference);
}
