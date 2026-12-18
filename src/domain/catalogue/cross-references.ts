import type {CatalogueEntry} from './types';
import {normalizePartNumber} from './search';

export function productCrossReferences(sku:string,values:readonly string[]):string[]{
  const seen=new Set([normalizePartNumber(sku)]);
  const result:string[]=[];
  for(const value of values){
    const label=value.normalize('NFKC').trim().replace(/\s+/g,' ');
    const key=normalizePartNumber(label);
    if(!key||label.length>160||seen.has(key))continue;
    seen.add(key);
    result.push(label);
    if(result.length===20)break;
  }
  return result;
}

export function catalogueCrossReferences(entry:CatalogueEntry):string[]{
  return entry.category==='filters'||entry.category==='brakes'
    ?productCrossReferences(entry.sku,entry.crossReferences??[]):[];
}
