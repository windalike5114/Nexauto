import type { CatalogueReference } from '../../domain/catalogue';
const strings=(value:unknown):string[]=>(Array.isArray(value)?value:[value]).filter((item):item is string|number=>typeof item==='string'||typeof item==='number').flatMap(item=>String(item).split(/\s*[;,|\n]\s*|\s+\/\s+/)).map(item=>item.trim()).filter(Boolean);
export function catalogueSearchReferences(input:{brake?:{supplierRef:string};filter?:{supplierRef:string;topstarRef:string};attributes?:Record<string,unknown>;sharedAttributes?:Record<string,unknown>}):CatalogueReference[]{
  const refs:CatalogueReference[]=[];
  if(input.brake)refs.push({value:input.brake.supplierRef,kind:'cross-reference',source:'Bendix DB'});
  if(input.filter)refs.push({value:input.filter.supplierRef,kind:'cross-reference',source:'Ryco'},{value:input.filter.topstarRef,kind:'supplier',source:'Topstar'});
  for(const attrs of [input.sharedAttributes??{},input.attributes??{}]){
    for(const key of ['cross_references','Cross references','Part references'])for(const value of strings(attrs[key]))refs.push({value,kind:'cross-reference',source:'Product catalogue'});
    for(const key of ['oe_numbers','oem_numbers','OE numbers','OEM numbers','oe_reference'])for(const value of strings(attrs[key]))refs.push({value,kind:'oe',source:'Product catalogue'});
    for(const key of ['supplier_ref','supplier_part_number','topstar_ref'])for(const value of strings(attrs[key]))refs.push({value,kind:'supplier',source:'Product catalogue'});
  }
  return refs;
}
