import type {SupabaseClient} from '@supabase/supabase-js';
import type {BulbReader,CheckoutVariantRow} from '../../domain/storefront-read';
type Dependencies={database:()=>SupabaseClient};
import { bulbProduct, mapBulbDetail, type BulbProductRow } from "@/src/domain/bulbs";
import {z} from 'zod';
const BulbProductRowSchema:z.ZodType<BulbProductRow>=z.object({
"id":z.string(),
"slug":z.string(),
"name":z.string(),
"description":z.string(),
"images":z.array(z.string()),
"active":z.boolean(),
"visibility_status":z.union([z.literal("internal"),z.literal("public"),z.literal("archived")]),
"content_status":z.union([z.literal("review"),z.literal("generated"),z.literal("approved"),z.literal("rejected")]),
"commerce_status":z.union([z.literal("catalog_only"),z.literal("enquiry"),z.literal("active"),z.literal("unavailable"),z.literal("discontinued")]),
"checkout_enabled":z.boolean(),
"detail_sections":z.array(z.object({
"title":z.string(),
"body":z.string()
})),
"product_variants":z.array(z.object({
"id":z.string(),
"product_id":z.string(),
"sku":z.string(),
"price":z.union([z.string(),z.number()]),
"stock":z.number(),
"active":z.boolean(),
"attributes":z.record(z.string(),z.union([z.string(),z.number()]))
})),
"product_attributes":z.union([z.null(),z.object({
"attributes":z.record(z.string(),z.array(z.string()))
})])
});
const BulbProductRowRowsSchema:z.ZodType<BulbProductRow[]>=z.array(z.object({
"id":z.string(),
"slug":z.string(),
"name":z.string(),
"description":z.string(),
"images":z.array(z.string()),
"active":z.boolean(),
"visibility_status":z.union([z.literal("internal"),z.literal("public"),z.literal("archived")]),
"content_status":z.union([z.literal("review"),z.literal("generated"),z.literal("approved"),z.literal("rejected")]),
"commerce_status":z.union([z.literal("catalog_only"),z.literal("enquiry"),z.literal("active"),z.literal("unavailable"),z.literal("discontinued")]),
"checkout_enabled":z.boolean(),
"detail_sections":z.array(z.object({
"title":z.string(),
"body":z.string()
})),
"product_variants":z.array(z.object({
"id":z.string(),
"product_id":z.string(),
"sku":z.string(),
"price":z.union([z.string(),z.number()]),
"stock":z.number(),
"active":z.boolean(),
"attributes":z.record(z.string(),z.union([z.string(),z.number()]))
})),
"product_attributes":z.union([z.null(),z.object({
"attributes":z.record(z.string(),z.array(z.string()))
})])
}));
const CheckoutVariantRowRowsSchema:z.ZodType<CheckoutVariantRow[]>=z.array(z.object({
"id":z.string(),
"product_id":z.string(),
"sku":z.string(),
"price":z.union([z.string(),z.number()]),
"stock":z.number(),
"attributes":z.record(z.string(),z.union([z.string(),z.number()])),
"active":z.boolean(),
"product_name":z.string(),
"category_slug":z.string()
}));


const columns = "id,slug,name,description,images,active,visibility_status,content_status,commerce_status,checkout_enabled,detail_sections,product_variants!inner(id,product_id,sku,price,stock,attributes,active),product_attributes(attributes)";



function visibleBulbs(deps:Dependencies) {
  return deps.database().from("products").select(columns)
    .eq("category_slug", "bulb").like("slug", "bulb-nbl%")
    .eq("active", true).eq("visibility_status", "public")
    .eq("product_variants.active", true);
}

 async function getBulbBySku(deps:Dependencies, sku: string) {
  if (!/^NBL\d{4}$/.test(sku)) return null;
  const { data, error } = await visibleBulbs(deps).eq("product_variants.sku", sku).maybeSingle();
  if (error) throw error;
  return data ? mapBulbDetail(BulbProductRowSchema.parse(data)) : null;
}

 async function listBulbCatalogProducts(deps:Dependencies) {
  const { data, error } = await visibleBulbs(deps).order("slug");
  if (error) throw error;
  return (BulbProductRowRowsSchema.parse(data)).flatMap((row) => {
    const detail = mapBulbDetail(row);
    return detail ? [bulbProduct(row, detail)] : [];
  });
}

 async function listBulbCatalogSkus(deps:Dependencies) {
  const { data, error } = await deps.database().from("product_variants")
    .select("sku,products!inner(category_slug,active,visibility_status)")
    .like("sku", "NBL%").eq("active", true)
    .eq("products.category_slug", "bulb").eq("products.active", true)
    .eq("products.visibility_status", "public").order("sku");
  if (error) throw error;
  return z.array(z.object({sku:z.string()})).parse(data ?? []).map((row) => row.sku).filter((sku) => /^NBL\d{4}$/.test(sku));
}

/** Compatibility for carts created before bulbs acquired database UUIDs. */
 async function getBulbCheckoutVariantsBySkus(deps:Dependencies, skus: string[]): Promise<CheckoutVariantRow[]> {
  if (!skus.length) return [];
  const { data, error } = await deps.database().from("checkout_eligible_product_variants")
    .select("id,product_id,sku,price,stock,attributes,active,product_name,category_slug")
    .eq("category_slug", "bulb").in("sku", skus);
  if (error) throw error;
  return CheckoutVariantRowRowsSchema.parse(data ?? []);
}

export function makeBulbReader(deps:Dependencies):BulbReader{
  return {getBulbBySku:(sku)=>getBulbBySku(deps, sku),
listBulbCatalogProducts:()=>listBulbCatalogProducts(deps),
listBulbCatalogSkus:()=>listBulbCatalogSkus(deps),
getBulbCheckoutVariantsBySkus:(skus)=>getBulbCheckoutVariantsBySkus(deps, skus)};
}
