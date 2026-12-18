import { z } from 'zod';
import { catalogueCategories,categoryFacetDefinitions,readCategory,type CatalogueRequest } from '../../domain/catalogue';
import { catalogueLocationPage } from './navigation';
const attributesAllowed=new Set(['position','filter_type','height_mm','outside_diameter_mm','thread_size','Bulb model','Socket / base','Technology','Voltage','Power','technology','voltage','code_format','battery_code','cross_references','Cross references','Part references','driver_length','passenger_length','rear_length']);
const input=z.strictObject({category:z.enum(['all','wipers','filters','brakes','bulbs']).default('all'),query:z.string().max(120).default(''),sort:z.enum(['featured','price-asc','price-desc','name-asc']).default('featured'),fit:z.boolean().default(false),
  dealsOnly:z.boolean().default(false),facets:z.record(z.string(),z.string().max(120)).default({}),page:z.number().int().min(1).max(10000).default(1)})
  .refine(value=>Object.keys(value.facets).length<=8&&Object.keys(value.facets).every(key=>(categoryFacetDefinitions[value.category]??[]).some(([allowed])=>allowed===key)))
  .transform(value=>({...value,query:value.query.trim(),facets:Object.fromEntries(Object.entries(value.facets).filter(([,value])=>value))}));
const attributes=z.record(z.string(),z.array(z.string().max(2000)).max(500)).transform(value=>Object.fromEntries(Object.entries(value).filter(([key])=>attributesAllowed.has(key))));
const entry=z.object({id:z.string(),sku:z.string().max(120),name:z.string().max(2000),category:z.enum(['all','wipers','filters','brakes','bulbs']),price:z.number().nonnegative(),image:z.string().max(2048),href:z.string().max(2048),purchasable:z.boolean(),outOfStock:z.boolean(),attributes,
  crossReferences:z.array(z.string().trim().min(1).max(160)).max(20),
  compareAtPrice:z.number().finite().nonnegative().nullable().optional(),
  regularPrice:z.number().finite().nonnegative().optional(),
  vehiclePositions:z.array(z.string().trim().min(1).max(120)).min(1).max(30).optional(),
  status:z.enum(['fits','conditional','not-listed','unavailable']).optional(),condition:z.string().max(10000).optional(),searchMatch:z.object({kind:z.enum(['sku','alias','oe','supplier','cross-reference','prefix']),value:z.string().max(160),source:z.string().max(120)}).optional()})
  .refine(value=>!value.outOfStock||!value.purchasable)
  .refine(value=>!value.vehiclePositions||(value.category==='bulbs'&&value.status==='fits'))
  .refine(value=>['filters','brakes'].includes(value.category)||value.crossReferences.length===0);
export const cataloguePageResponse=z.object({items:z.array(entry).max(24),total:z.number().int().nonnegative(),page:z.number().int().min(1).max(10000),pageSize:z.literal(24),
  counts:z.record(z.string(),z.number().int().nonnegative()).transform(value=>Object.fromEntries(Object.entries(value).filter(([key])=>catalogueCategories.some(([id])=>id===key)))),
  facets:z.array(z.object({key:z.string(),label:z.string(),values:z.array(z.string().max(2000)).max(1000)})).max(8),selectionKey:z.string(),filterKey:z.string(),error:z.string()})
  .refine(value=>value.items.length===Math.min(24,Math.max(0,value.total-(value.page-1)*24)));
export function parseCatalogueRequest(value:unknown):CatalogueRequest{return input.parse(value);}
export function catalogueRequestFromLocation(params:Record<string,string|undefined>,page=catalogueLocationPage(params.page),hasVehicle=true):CatalogueRequest{
  const category=readCategory(params.category),allowed=new Set((categoryFacetDefinitions[category]??[]).map(([key])=>key));
  return parseCatalogueRequest({category,query:(params.q??'').slice(0,120),sort:['featured','price-asc','price-desc','name-asc'].includes(params.sort??'')?params.sort:'featured',fit:hasVehicle&&params.fit==='vehicle',dealsOnly:params.deals==='1',page,
    facets:Object.fromEntries(Object.entries(params).flatMap(([key,value])=>key.startsWith('f.')&&allowed.has(key.slice(2))&&typeof value==='string'?[[key.slice(2),value.slice(0,120)]]:[]))});
}
