import type {SupabaseClient} from '@supabase/supabase-js';
import {z} from 'zod';
import type {CommercialOffer} from '../../domain/commerce';
import type {WiperSet} from '../../domain/storefront';
import {frontWiperListingTitle,frontWiperCatalogueAttributes} from '../../domain/storefront';
import type {CatalogueSnapshotRepository,CatalogueReference} from '../../domain/catalogue';
type Dependencies={database:()=>SupabaseClient;sets:()=>Promise<WiperSet[]>;offers:(skus:string[])=>Promise<CommercialOffer[]>;
  references:(skus:string[])=>Promise<Map<string,CatalogueReference[]>>;image:(set:WiperSet)=>string};
import { categoryFromDatabase, type CatalogueEntry } from '../../domain/catalogue';
import { isStorefrontCategoryVisible } from '../../domain/catalogue';
import brakeMetadata from '@/data/brake-pads/catalog.json';
import filterMetadata from '@/data/oil-filters/catalog.json';
import { prepareCatalogueEntry } from '@/src/domain/catalogue';
import { catalogueSearchReferences } from './metadata';

export async function readAll<T>(build:(from:number,to:number)=>PromiseLike<{data:unknown[]|null;error:{message:string}|null}>,decode:z.ZodType<T>):Promise<T[]>{
  const result:T[]=[];
  for(let from=0;;from+=1000){
    const page=await build(from,from+999);
    if(page.error)throw new Error(page.error.message);
    const rows=decode.array().max(1000).parse(page.data??[]);result.push(...rows);
    if(rows.length<1000)return result;
  }
}
type Variant = { id: string; sku: string; price: number | string; stock:number; active: boolean; attributes: Record<string, unknown> };
type Row = { id: string; slug: string; name: string; category_slug: string; images: string[]; active: boolean; commerce_status: string; content_status: string; checkout_enabled: boolean; product_variants: Variant[]; product_attributes: { attributes: Record<string, unknown> } | Array<{ attributes: Record<string, unknown> }> | null };
function safeAttributes(value: Record<string, unknown> = {}) {
  const allowed = new Set(['position', 'filter_type', 'height_mm', 'outside_diameter_mm', 'thread_size', 'Bulb model', 'Socket / base', 'Technology', 'Voltage', 'Power', 'technology', 'voltage', 'code_format', 'battery_code', 'cross_references', 'Cross references', 'Part references']);
  return Object.fromEntries(Object.entries(value).filter(([key]) => allowed.has(key)).map(([key, values]) => [key, (Array.isArray(values) ? values : [values]).filter(v => typeof v === 'string' || typeof v === 'number').map(v => String(v).trim()).filter(Boolean)]));
}
async function readSnapshot(deps:Dependencies):Promise<CatalogueEntry[]> {
  const db = deps.database();
  const [rows, sets, commercialOffers,references] = await Promise.all([
    readAll<Row>((from, to) => db.from('products').select('id,slug,name,category_slug,images,active,commerce_status,content_status,checkout_enabled,product_variants(id,sku,price,stock,active,attributes),product_attributes(attributes)').eq('active', true).eq('visibility_status', 'public').order('id').range(from, to), rowSchema),
    deps.sets(),
    deps.offers([...brakeMetadata, ...filterMetadata].map(row => row.sku)),
    deps.references([...brakeMetadata,...filterMetadata].map(row=>row.sku))
  ]);
  const entries: CatalogueEntry[] = [];
  for (const row of rows) {
    if (!isStorefrontCategoryVisible(row.category_slug)) continue;
    if (['vehicle-fit-battery', 'vehicle-fit-oil-filter'].includes(row.slug) || row.category_slug === 'wiper') continue;
    const attributeRow = Array.isArray(row.product_attributes) ? row.product_attributes[0] : row.product_attributes;
    for (const variant of row.product_variants.filter(variant => variant.active)) {
      const attributes = { ...safeAttributes(attributeRow?.attributes), ...safeAttributes(variant.attributes) };
      const brake = brakeMetadata.find(p => p.sku === variant.sku), filter = filterMetadata.find(p => p.sku === variant.sku);
      // Retired supplier-reference filter records are knowledge, not extra storefront products.
      if (row.category_slug === 'filter' && (!/^NOF\d+$/.test(variant.sku) || !filter)) continue;
      if (row.category_slug === 'brake-pad' && (!/^NBP\d+$/.test(variant.sku) || !brake)) continue;
      const commercial = commercialOffers.find(offer => offer.sku === variant.sku);
      const inventoryQuantity = commercial?.inventoryQuantity ?? variant.stock;
      if (['filter','brake-pad'].includes(row.category_slug) && (!commercial || commercial.productId !== row.id || commercial.variantId !== variant.id)) throw new Error('Commercial product mapping is unavailable.');
      if (brake) attributes.position = [brake.position.toLowerCase().startsWith('front') ? 'Front' : brake.position.toLowerCase().startsWith('rear') ? 'Rear' : brake.position];
      if (filter) Object.assign(attributes, { filter_type: [filter.category], height_mm: [String(filter.heightMm)], outside_diameter_mm: [String(filter.outerDiameter)], ...(filter.threadSize ? { thread_size: [filter.threadSize] } : {}) });
      const category = categoryFromDatabase(row.category_slug);
      const href = category === 'brakes' ? `/brake-pads/${variant.sku}` : category === 'filters' ? `/oil-filters/${variant.sku}` : category === 'bulbs' ? `/bulbs/${variant.sku}` : `/products/${row.slug}`;
      entries.push({ id: variant.id, productId: row.id, variantId: variant.id, sku: variant.sku, name: brake?.title ?? filter?.title ?? row.name, category, price: commercial?.price ?? Number(variant.price), ...(commercial?.regularPrice!==undefined?{compareAtPrice:commercial.compareAtPrice,regularPrice:commercial.regularPrice}:{}), image: brake?.imageUrl ?? filter?.imageUrl ?? row.images?.[0] ?? '/products/wiper-blade.png', href,
        inventoryQuantity,purchasable: commercial ? commercial.purchasable : row.content_status === 'approved' && row.commerce_status === 'active' && row.checkout_enabled && inventoryQuantity!==0,
        attributes,crossReferences:brake?[brake.supplierRef]:filter?[filter.supplierRef]:[],
        searchReferences:[...catalogueSearchReferences({brake,filter,attributes:variant.attributes,sharedAttributes:attributeRow?.attributes}),...(references.get(variant.sku)??[])] });
    }
  }
  // Preserve the canonical complete-pair SKU and database commerce gate; no arbitrary slicing.
  for (const set of sets) entries.push({ id: set.id, sku: set.sku, name: frontWiperListingTitle(set), category: 'wipers', price: set.price, compareAtPrice:set.compareAtPrice,...(set.regularPrice!==undefined?{regularPrice:set.regularPrice}:{}), image: deps.image(set), href: `/wipers/${set.sku}`, purchasable: set.purchasable,inventoryQuantity:set.inventoryQuantity, attributes: frontWiperCatalogueAttributes(set) });
  return [...new Map(entries.map(entry => [entry.sku, entry])).values()].map(prepareCatalogueEntry).sort((a,b)=>Number(b.purchasable)-Number(a.purchasable)||a.sku.localeCompare(b.sku,undefined,{numeric:true}));
}

const attributes=z.record(z.string(),z.unknown()).nullable().transform(value=>value??{});
const attributeRow=z.object({attributes});
const rowSchema:z.ZodType<Row>=z.object({id:z.string(),slug:z.string(),name:z.string(),category_slug:z.string(),
  images:z.array(z.string()).nullable().transform(value=>value??[]),active:z.boolean(),commerce_status:z.string(),
  content_status:z.string(),checkout_enabled:z.boolean(),product_variants:z.array(z.object({id:z.string(),sku:z.string(),
    price:z.union([z.string(),z.number()]).transform(Number).pipe(z.number().finite().nonnegative()),stock:z.number().int().nonnegative(),active:z.boolean(),attributes})),
  product_attributes:z.union([attributeRow,z.array(attributeRow)]).nullable()});
export function makeCatalogueSnapshotRepository(deps:Dependencies):CatalogueSnapshotRepository{return {entries:()=>readSnapshot(deps)};}
