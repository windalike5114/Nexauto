import "server-only";
import { z } from "zod";
import { getCommercialOffer, getCommercialOffers } from "./commercial-products";
import { resolveCommercialAlias, type CommercialOffer } from "@/src/domain/commerce";
import { commercialPresentation } from "@/src/interface/commerce";
import brakePadCatalogJson from "@/data/brake-pads/catalog.json";
import { buildBrakePadSpecifications, type BrakePadDetail, type BrakePadPosition } from "@/lib/brake-pad";
import type { Product, ProductVariant } from '@/src/domain/storefront';

const metadataSchema = z.object({
  sku:z.string(), supplierRef:z.string(), title:z.string(), position:z.string(),
  lengthMm:z.number(), widthMm:z.number(), thicknessMm:z.number(), imageUrl:z.string(), imageIsPlaceholder:z.boolean(),
  fitments:z.array(z.object({make:z.string(),model:z.string(),chassis:z.string(),engine:z.string()})),
});
type BrakePadCatalogRow = z.infer<typeof metadataSchema>;

const brakePadCatalog = z.array(metadataSchema).parse(brakePadCatalogJson);

export async function getBrakePadBySlugOrPartNumber(value: string): Promise<BrakePadDetail | null> {
  const row = resolveCommercialAlias(value, brakePadCatalog);
  if (!row) return null;
  const offer = await getCommercialOffer(row.sku);
  return offer && offer.productActive && offer.visibilityStatus === 'public' ? createDetail(row, offer) : null;
}

export async function getBrakePadDetail(product: Product): Promise<BrakePadDetail | null> {
  const skuFromSlug = product.slug.replace(/^brake-pad-/i, "");
  const row = resolveCommercialAlias(skuFromSlug, brakePadCatalog);
  if (!row) return null;
  const offer = await getCommercialOffer(row.sku);
  return offer && offer.productActive && offer.visibilityStatus === 'public' ? createDetail(row, offer) : null;
}

export async function listBrakePadCatalogProducts(skus?: string[]) {
  const selected = skus ? brakePadCatalog.filter(row => skus.includes(row.sku)) : brakePadCatalog;
  const offers = await getCommercialOffers(selected.map(row => row.sku));
  return selected.flatMap(row => {
    const offer = offers.find(item => item.sku === row.sku);
    return offer && offer.productActive && offer.visibilityStatus === 'public' ? [createProduct(row, offer)] : [];
  });
}

export function listBrakePadCatalogSkus() {
  return brakePadCatalog.map((row) => row.sku);
}

function createDetail(row: BrakePadCatalogRow, offer: CommercialOffer): BrakePadDetail {
  const product = createProduct(row, offer);
  const variant = createVariant(row, offer);
  const position = readPosition(row.position);
  const specifications = buildBrakePadSpecifications({
    partNumber: row.sku,
    position,
    lengthMm: row.lengthMm,
    widthMm: row.widthMm,
    thicknessMm: row.thicknessMm,
    packDescription: row.position
  });

  return {
    product,
    variant,
    commercial: commercialPresentation(offer).commercial,
    partNumber: row.sku,
    supplierRef: row.supplierRef,
    title: row.title,
    position,
    lengthMm: row.lengthMm,
    widthMm: row.widthMm,
    thicknessMm: row.thicknessMm,
    packDescription: row.position,
    verificationStatus: offer.contentStatus === "approved" ? "verified" : offer.contentStatus,
    fitments: row.fitments,
    specifications,
    imageUrl: row.imageUrl,
    imageIsIllustrative: row.imageIsPlaceholder
  };
}

function createProduct(row: BrakePadCatalogRow, offer: CommercialOffer): Product {
  return {
    ...commercialPresentation(offer).product,
    slug: `brake-pad-${row.sku.toLowerCase()}`,
    name: row.title,
    category: "brake-pad",
    description: `${row.position}. Dimensions and vehicle applications are listed on the product page.`,
    detailSections: [],
    videoUrl: null,
    images: [row.imageUrl],

  };
}

function createVariant(row: BrakePadCatalogRow, offer: CommercialOffer): ProductVariant {
  return {
    ...commercialPresentation(offer).variant,
    attributes: {
      supplier_ref: row.supplierRef,
      position: row.position,
      length_mm: row.lengthMm,
      width_mm: row.widthMm,
      thickness_mm: row.thicknessMm
    },
  };
}

function readPosition(value: string): BrakePadPosition {
  const normalized = value.toLowerCase();
  if (normalized.startsWith("front")) return "Front";
  if (normalized.startsWith("rear")) return "Rear";
  return "Unknown";
}
