import type {SupabaseClient} from '@supabase/supabase-js';
import type {ProductReader,CheckoutVariantRow} from '../../domain/storefront-read';
import type {CommercialOffer} from '../../domain/commerce';
type Dependencies={database:()=>SupabaseClient; offers:(skus:string[])=>Promise<CommercialOffer[]>};
import type { Category, Product, ProductAttributes, ProductDetailSection, ProductVariant } from '@/src/domain/storefront';
import { isStorefrontCategoryVisible } from '@/lib/storefront-visibility';
import {z} from 'zod';
import {campaignPrice,campaignState,campaignPercent} from '../../domain/campaign';
const CategoryRowRowsSchema:z.ZodType<CategoryRow[]>=z.array(z.object({
"slug":z.string(),
"name":z.string(),
"description":z.union([z.null(),z.string()])
}));
const ProductRowRowsSchema:z.ZodType<ProductRow[]>=z.array(z.object({
"id":z.string(),
"slug":z.string(),
"name":z.string(),
"category_slug":z.string(),
"price":z.union([z.string(),z.number()]),
"description":z.union([z.null(),z.string()]),
"detail_sections":z.union([z.undefined(),z.null(),z.array(z.unknown())]).optional(),
"video_url":z.union([z.undefined(),z.null(),z.string()]).optional(),
"images":z.union([z.null(),z.array(z.string())]),
"active":z.boolean(),
"visibility_status":z.union([z.literal("internal"),z.literal("public"),z.literal("archived")]),
"content_status":z.union([z.literal("review"),z.literal("generated"),z.literal("approved"),z.literal("rejected")]),
"commerce_status":z.union([z.literal("catalog_only"),z.literal("enquiry"),z.literal("active"),z.literal("unavailable"),z.literal("discontinued")]),
"checkout_enabled":z.boolean()
}));
const ProductRowSchema:z.ZodType<ProductRow>=z.object({
"id":z.string(),
"slug":z.string(),
"name":z.string(),
"category_slug":z.string(),
"price":z.union([z.string(),z.number()]),
"description":z.union([z.null(),z.string()]),
"detail_sections":z.union([z.undefined(),z.null(),z.array(z.unknown())]).optional(),
"video_url":z.union([z.undefined(),z.null(),z.string()]).optional(),
"images":z.union([z.null(),z.array(z.string())]),
"active":z.boolean(),
"visibility_status":z.union([z.literal("internal"),z.literal("public"),z.literal("archived")]),
"content_status":z.union([z.literal("review"),z.literal("generated"),z.literal("approved"),z.literal("rejected")]),
"commerce_status":z.union([z.literal("catalog_only"),z.literal("enquiry"),z.literal("active"),z.literal("unavailable"),z.literal("discontinued")]),
"checkout_enabled":z.boolean()
});
const ProductAttributesSchema:z.ZodType<ProductAttributes>=z.record(z.string(),z.array(z.union([z.string(),z.number()])));
const VariantRowRowsSchema:z.ZodType<VariantRow[]>=z.array(z.object({
"id":z.string(),
"product_id":z.string(),
"sku":z.string(),
"price":z.union([z.string(),z.number()]),
"stock":z.number(),
"attributes":z.record(z.string(),z.union([z.string(),z.number()])),
"active":z.boolean()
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
const databaseRowSchema:z.ZodType<{ title: unknown }>=z.object({
"title":z.unknown()
});
const databaseRowSchema1:z.ZodType<{ body: unknown }>=z.object({
"body":z.unknown()
});


type ProductRow = {
  id: string;
  slug: string;
  name: string;
  category_slug: string;
  price: string | number;
  description: string | null;
  detail_sections?: unknown[] | null;
  video_url?: string | null;
  images: string[] | null;
  active: boolean;
  visibility_status: "internal" | "public" | "archived";
  content_status: "generated" | "review" | "approved" | "rejected";
  commerce_status: "catalog_only" | "enquiry" | "active" | "unavailable" | "discontinued";
  checkout_enabled: boolean;
};

type CategoryRow = {
  slug: string;
  name: string;
  description: string | null;
};

type VariantRow = {
  id: string;
  product_id: string;
  sku: string;
  price: string | number;
  stock: number;
  attributes: Record<string, string | number>;
  active: boolean;
};




function mapProduct(row: ProductRow): Product {
  const purchasable = row.active
    && row.visibility_status === "public"
    && row.content_status === "approved"
    && row.commerce_status === "active"
    && row.checkout_enabled;
  return {
    id: row.id,
    slug: row.slug,
    ...(row.slug==='h11-headlight-license-plate-bulb-bundle'?{sku:'NXLB-H11-4P-LP'}:{}),
    name: row.name,
    category: row.category_slug,
    price: Number(row.price),
    description: row.description ?? "",
    detailSections: parseDetailSections(row.detail_sections ?? null),
    videoUrl: row.video_url ?? null,
    images: row.images ?? [],
    active: row.active,
    visibilityStatus: row.visibility_status,
    contentStatus: row.content_status,
    commerceStatus: row.commerce_status,
    checkoutEnabled: row.checkout_enabled,
    purchasable
  };
}

function mapCategory(row: CategoryRow): Category {
  return {
    slug: row.slug,
    name: row.name,
    description: row.description ?? ""
  };
}

function mapVariant(row: VariantRow): ProductVariant {
  return {
    id: row.id,
    productId: row.product_id,
    sku: row.sku,
    price: Number(row.price),
    ...(campaignState().active&&campaignPercent({sku:row.sku,price:Number(row.price)})>0?campaignPrice({price:Number(row.price),sku:row.sku}):{}),
    stock: row.stock,
    attributes: row.attributes ?? {},
    active: row.active
  };
}

 async function listCategories(deps:Dependencies) {
  const supabase = deps.database();
  const { data, error } = await supabase.from("categories").select("slug,name,description").order("sort_order");

  if (error) throw error;
  return (CategoryRowRowsSchema.parse(data)).filter(row => isStorefrontCategoryVisible(row.slug)).map(mapCategory);
}

 async function listProducts(deps:Dependencies, categorySlug?: string) {
  const supabase = deps.database();
  const selectColumns = "id,slug,name,category_slug,price,description,detail_sections,video_url,images,active,visibility_status,content_status,commerce_status,checkout_enabled";
  const fallbackSelectColumns = "id,slug,name,category_slug,price,description,images,active,visibility_status,content_status,commerce_status,checkout_enabled";
  const query = buildProductsQuery(supabase, selectColumns, categorySlug);

  const result = await query;
  let data: unknown[] | null = result.data;
  let error = result.error;

  if (isMissingOptionalProductContentColumn(error)) {
    const fallback = await buildProductsQuery(supabase, fallbackSelectColumns, categorySlug);
    data = fallback.data;
    error = fallback.error;
  }

  if (error) throw error;
  return alignCommercialProducts(deps, (ProductRowRowsSchema.parse(data)).filter(row => isStorefrontCategoryVisible(row.category_slug)).map(mapProduct));
}

 async function getProductBySlug(deps:Dependencies, slug: string) {
  const supabase = deps.database();
  const result = await supabase
    .from("products")
    .select("id,slug,name,category_slug,price,description,detail_sections,video_url,images,active,visibility_status,content_status,commerce_status,checkout_enabled")
    .eq("slug", slug)
    .eq("active", true)
    .eq("visibility_status", "public")
    .single();
  let data: unknown | null = result.data;
  let error = result.error;

  if (isMissingOptionalProductContentColumn(error)) {
    const fallback = await supabase
      .from("products")
      .select("id,slug,name,category_slug,price,description,images,active,visibility_status,content_status,commerce_status,checkout_enabled")
      .eq("slug", slug)
      .eq("active", true)
      .eq("visibility_status", "public")
      .single();
    data = fallback.data;
    error = fallback.error;
  }

  if (error) {
    if (error.code === "PGRST116") return null;
    throw error;
  }

  const [product] = await alignCommercialProducts(deps, [mapProduct(ProductRowSchema.parse(data))]);
  if (!product) return null;
  return isStorefrontCategoryVisible(product.category) ? product : null;
}

async function alignCommercialProducts(deps:Dependencies, products: Product[]): Promise<Product[]> {
  const managed = products.filter(product => ['filter','brake-pad'].includes(product.category));
  if (!managed.length) return products;

  const skus = managed.map(product => product.slug.replace(/^(?:oil-filter|brake-pad)-/i,'').toUpperCase()).filter(sku => /^(?:NOF|NBP)\d{4}$/.test(sku));
  const offers = await deps.offers(skus);
  return products.map(product => {
    if (!managed.includes(product)) return product;
    const offer = offers.find(offer => offer.productId === product.id);
    return offer ? {...product,price:offer.price,...(offer.regularPrice!==undefined?{compareAtPrice:offer.compareAtPrice,regularPrice:offer.regularPrice,discountPercent:offer.discountPercent}:{}),inventoryQuantity:offer.inventoryQuantity,active:offer.productActive,visibilityStatus:offer.visibilityStatus,
      contentStatus:offer.contentStatus,commerceStatus:offer.commerceStatus,checkoutEnabled:offer.checkoutEnabled,purchasable:offer.purchasable} : {...product,purchasable:false,checkoutEnabled:false};
  });
}

 async function getProductAttributes(deps:Dependencies, productId: string) {
  const supabase = deps.database();
  const { data, error } = await supabase
    .from("product_attributes")
    .select("attributes")
    .eq("product_id", productId)
    .single();

  if (error) {
    if (error.code === "PGRST116") return {};
    throw error;
  }

  return ProductAttributesSchema.parse(data.attributes ?? {});
}

 async function listProductVariants(deps:Dependencies, productId: string) {
  const supabase = deps.database();
  const { data, error } = await supabase
    .from("product_variants")
    .select("id,product_id,sku,price,stock,attributes,active")
    .eq("product_id", productId)
    .eq("active", true)
    .order("sku");

  if (error) throw error;
  return (VariantRowRowsSchema.parse(data)).map(mapVariant);
}



 async function getVariantsByIds(deps:Dependencies, variantIds: string[]) {
  if (variantIds.length === 0) return [];

  const supabase = deps.database();
  const { data, error } = await supabase
    .from("checkout_eligible_product_variants")
    .select("id,product_id,sku,price,stock,attributes,active,product_name,category_slug")
    .in("id", variantIds);

  if (error) throw error;
  return CheckoutVariantRowRowsSchema.parse(data);
}

function buildProductsQuery(
  supabase: SupabaseClient,
  columns: string,
  categorySlug?: string
) {
  let query = supabase
    .from("products")
    .select(columns)
    .eq("active", true)
    .eq("visibility_status", "public")
    .order("created_at", { ascending: false });

  if (categorySlug) {
    query = query.eq("category_slug", categorySlug);
  }

  return query;
}

function isMissingOptionalProductContentColumn(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return error.code === "42703" && (error.message?.includes("detail_sections") || error.message?.includes("video_url"));
}

function parseDetailSections(value: unknown[] | null): ProductDetailSection[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const title = "title" in entry ? String((databaseRowSchema.parse(entry)).title ?? "") : "";
      const body = "body" in entry ? String((databaseRowSchema1.parse(entry)).body ?? "") : "";
      if (!title.trim() || !body.trim()) return null;
      return { title, body };
    })
    .filter((entry): entry is ProductDetailSection => Boolean(entry));
}

export function makeProductReader(deps:Dependencies):ProductReader{
  return {listCategories:()=>listCategories(deps),
listProducts:(categorySlug)=>listProducts(deps, categorySlug),
getProductBySlug:(slug)=>getProductBySlug(deps, slug),
getProductAttributes:(productId)=>getProductAttributes(deps, productId),
listProductVariants:(productId)=>listProductVariants(deps, productId),
getVariantsByIds:(variantIds)=>getVariantsByIds(deps, variantIds)};
}
