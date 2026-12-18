import type { CatalogueEntry,CatalogueIndex,CatalogueReference,SearchMatch } from './types';
export function normalizePartNumber(value:string){return value.normalize('NFKC').toUpperCase().replace(/[\s‐‑‒–—_-]/g,'');}
function partLike(value:string){const text=value.normalize('NFKC');return /^[A-Z0-9\s‐‑‒–—_-]+$/i.test(text)&&(/[A-Z]/i.test(text)&&/\d/.test(text)||/^\d{5,}$/.test(normalizePartNumber(text)));}
const normalizedText=(value:string)=>value.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
function references(entry:CatalogueEntry){
  const values:CatalogueReference[]=[...(entry.searchReferences??[])];
  for(const key of ['cross_references','Cross references','Part references'])for(const value of entry.attributes[key]??[])values.push({value,kind:'cross-reference',source:'Product catalogue'});
  if(/^NBP\d{4}$/.test(entry.sku))values.push({value:`brake-pad-${entry.sku}`,kind:'alias',source:'NexAuto'});
  for(const row of [...values])if(/^DB(?:1405|1849|2193)$/.test(normalizePartNumber(row.value)))values.push({value:normalizePartNumber(row.value)+'W',kind:'alias',source:'Previous NexAuto code'});
  return [...new Map(values.filter(row=>partLike(row.value)).map(row=>[`${row.kind}:${normalizePartNumber(row.value)}:${row.source}`,row])).values()];
}
export function prepareCatalogueEntry(entry:CatalogueEntry):CatalogueEntry&{searchIndex:CatalogueIndex}{
  const refs=references(entry);
  return {...entry,searchIndex:{sku:normalizePartNumber(entry.sku),references:refs.map(row=>({...row,key:normalizePartNumber(row.value)})),
    text:normalizedText([entry.sku,entry.name,...Object.values(entry.attributes).flat(),...refs.map(row=>row.value)].join(' '))}};
}
function match(index:CatalogueIndex,query:{part:string;terms:string[]}):{rank:number;detail?:SearchMatch}|null{
  if(query.part){
    if(index.sku===query.part)return {rank:0,detail:{kind:'sku',value:index.sku,source:'NexAuto'}};
    const exact=index.references.filter(ref=>ref.key===query.part).sort((a,b)=>Number(b.kind==='oe'||b.kind==='alias')-Number(a.kind==='oe'||a.kind==='alias'))[0];
    if(exact)return {rank:exact.kind==='oe'||exact.kind==='alias'?1:2,detail:{kind:exact.kind,value:exact.value,source:exact.source}};
    if(query.part.length>=3){
      const prefix=index.sku.startsWith(query.part)?{value:index.sku,source:'NexAuto'}:index.references.find(ref=>ref.key.startsWith(query.part));
      if(prefix)return {rank:3,detail:{kind:'prefix',value:prefix.value,source:prefix.source}};
    }
  }
  return query.terms.every(term=>index.text.includes(term))?{rank:4}:null;
}
export function searchCatalogue(entries:CatalogueEntry[],text:string){
  const normalized=normalizedText(text),query={terms:normalized.split(' ').filter(Boolean),part:partLike(text)?normalizePartNumber(text):''};
  if(!query.terms.length)return entries.map(entry=>entry.searchMatch||entry.searchRank?{...entry,searchRank:0,searchMatch:undefined}:entry);
  return entries.flatMap(entry=>{
    const index=entry.searchIndex??prepareCatalogueEntry(entry).searchIndex;
    const result=match(index,query);return result?[{...entry,searchRank:result.rank,searchMatch:result.detail}]:[];
  });
}
