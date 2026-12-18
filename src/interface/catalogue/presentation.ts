import {normalizePartNumber} from '../../domain/catalogue';
import type {PublicCatalogueEntry} from './types';
import type { Route } from 'next';
export function catalogueMatchLabel(entry:Pick<PublicCatalogueEntry,'sku'|'crossReferences'|'searchMatch'>){
  const match=entry.searchMatch;
  if(!match||[entry.sku,...entry.crossReferences].some(value=>normalizePartNumber(value)===normalizePartNumber(match.value)))return '';
  const label={sku:'SKU match',alias:'Previous code',oe:'OE number',supplier:'Supplier part number','cross-reference':'Cross-reference',prefix:'Part number starts with'};
  return `${label[match.kind]}: ${match.value}${match.kind==='sku'?'':` · ${match.source}`}`;
}

function isProductRoute(value: string): value is Route {
  return /^\/(?:wipers|brake-pads|oil-filters|bulbs|products)\/[a-z0-9._%~-]+(?:[?#][^\s]*)?$/i.test(value);
}

export function catalogueProductHref(value: string): Route {
  return isProductRoute(value) ? value : '/contact';
}
