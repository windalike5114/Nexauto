import "server-only";
import { z } from "zod";
import { getCommercialOffer, getCommercialOffers } from "./commercial-products";
import type { CommercialOffer } from "@/src/domain/commerce";
import { commercialPresentation } from "@/src/interface/commerce";
import oilFilterCatalogJson from "@/data/oil-filters/catalog.json";
import { buildOilFilterSpecifications, isCanonicalOilFilterSku, type OilFilterDetail } from "@/lib/oil-filter";
import type { Product, ProductVariant } from '@/src/domain/storefront';

const metadataSchema = z.object({
  sku:z.string(), topstarRef:z.string(), supplierRef:z.string(), title:z.string(),
  category:z.enum(['Cartridge','Spin-On','Unknown']), brands:z.string(), mostlyFor:z.string(),
  heightMm:z.number(), outerDiameter:z.string(), insideDiameter:z.string(), threadSize:z.string(), sealRingSize:z.string(), imageUrl:z.string(),
});
type OilFilterCatalogRow = z.infer<typeof metadataSchema>;

const oilFilterCatalog = z.array(metadataSchema).parse(oilFilterCatalogJson);
const catalogueBySku = new Map(oilFilterCatalog.map((row) => [row.sku, row]));

export async function getOilFilterBySku(value: string): Promise<OilFilterDetail | null> {
  const decoded = decodeURIComponent(value).trim();
  if (!isCanonicalOilFilterSku(decoded)) return null;
  const row = catalogueBySku.get(decoded);
  if (!row) return null;
  const offer = await getCommercialOffer(row.sku);
  return offer && offer.productActive && offer.visibilityStatus === 'public' ? createDetail(row, offer) : null;
}
export async function listOilFilterCatalogProducts(skus?: string[]) {
  const selected = skus ? oilFilterCatalog.filter(row => skus.includes(row.sku)) : oilFilterCatalog;
  const offers = await getCommercialOffers(selected.map(row => row.sku));
  return selected.flatMap(row => {
    const offer = offers.find(item => item.sku === row.sku);
    return offer && offer.productActive && offer.visibilityStatus === 'public' ? [createProduct(row, offer)] : [];
  });
}

export function listOilFilterCatalogSkus() {
  return oilFilterCatalog.map((row) => row.sku);
}

function createDetail(row: OilFilterCatalogRow, offer: CommercialOffer): OilFilterDetail {
  const product = createProduct(row, offer);
  const variant = createVariant(row, offer);
  const specifications = buildOilFilterSpecifications({
    construction: row.category,
    heightMm: row.heightMm,
    outsideDiameter: row.outerDiameter,
    insideDiameter: row.insideDiameter || undefined,
    threadSize: row.threadSize || undefined,
    sealRingSize: row.sealRingSize || undefined
  });

  return {
    product,
    variant,
    commercial: commercialPresentation(offer).commercial,
    partNumber: row.sku,
    supplierRef: row.supplierRef,
    title: row.title,
    construction: row.category,
    brands: row.brands,
    mostlyFor: row.mostlyFor,
    heightMm: row.heightMm,
    outsideDiameter: row.outerDiameter,
    insideDiameter: row.insideDiameter || undefined,
    threadSize: row.sealRingSize ? undefined : row.threadSize || undefined,
    sealRingSize: row.sealRingSize || undefined,
    specifications,
    imageUrl: row.imageUrl,
    imageIsIllustrative: false
  };
}
function createProduct(row: OilFilterCatalogRow, offer: CommercialOffer): Product {
  return {
    ...commercialPresentation(offer).product,
    slug: `oil-filter-${row.sku.toLowerCase()}`,
    name: row.title,
    category: "filter",
    description: `Mostly for ${row.mostlyFor}.`,
    detailSections: [],
    videoUrl: null,
    images: [row.imageUrl],

  };
}

function createVariant(row: OilFilterCatalogRow, offer: CommercialOffer): ProductVariant {
  return {
    ...commercialPresentation(offer).variant,
    attributes: {
      supplier_ref: row.supplierRef,
      filter_type: row.category,
      height_mm: row.heightMm,
      outside_diameter_mm: row.outerDiameter,
      inside_diameter: row.insideDiameter,
      thread_size: row.threadSize,
      seal_ring_size: row.sealRingSize
    },
  };
}
