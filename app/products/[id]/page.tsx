import { notFound, permanentRedirect } from "next/navigation";
import { ProductDetailContent } from "@/components/product-detail-content";
import { getProductAttributes, getProductBySlug, listProductVariants } from "@/src/infrastructure/di/storefront-read";
import { getBrakePadDetail } from "@/lib/queries/brake-pad-catalog";
import type { Metadata } from 'next';
import { publicPageMetadata } from '@/src/interface/seo';
import {readLegacyOilFilterSku} from '@/src/infrastructure/di/commerce';

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const legacySku=await readLegacyOilFilterSku(id);
  if(legacySku)return {alternates:{canonical:`https://nexautoparts.co.nz/oil-filters/${legacySku}`}};
  const product = await getProductBySlug(id);
  if (!product) return { title: 'Product not found', robots: { index: false } };
  const brakePad = product.category === 'brake-pad' ? await getBrakePadDetail(product) : null;
  return publicPageMetadata({
    title: brakePad ? brakePad.title : product.name,
    description: product.description,
    path: brakePad ? `/brake-pads/${encodeURIComponent(brakePad.partNumber)}`
      : `/products/${encodeURIComponent(product.slug)}`,
    image: product.images[0],
  });
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const legacySku=await readLegacyOilFilterSku(id);
  if(legacySku)permanentRedirect(`/oil-filters/${legacySku}`);
  const product = await getProductBySlug(id);

  if (!product) notFound();

  if (product.category === "bulb" && /^bulb-nbl\d{4}$/i.test(product.slug)) {
    permanentRedirect(`/bulbs/${product.slug.replace(/^bulb-/i, "").toUpperCase()}`);
  }

  if (product.category === "filter") {
    notFound();
  }

  if (product.category === "brake-pad") {
    const detail = await getBrakePadDetail(product);
    if (!detail) notFound();
    permanentRedirect(`/brake-pads/${encodeURIComponent(detail.partNumber)}`);
  }

  const [attributes, variants] = await Promise.all([
    getProductAttributes(product.id),
    listProductVariants(product.id)
  ]);
  return <ProductDetailContent product={product} attributes={attributes} variants={variants}/>;
}
