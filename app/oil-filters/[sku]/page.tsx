import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OilFilterProductView } from "@/components/oil-filter-product-view";
import { readProductVehicleView } from '@/src/infrastructure/di/product-detail';
import { getOilFilterBySku } from "@/lib/queries/oil-filter-catalog";
import { publicPageMetadata } from '@/src/interface/seo';

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ sku: string }> }): Promise<Metadata> {
  const { sku } = await params;
  const detail = await getOilFilterBySku(sku);
  if (!detail) return { title: "Oil Filter", description: "Oil-filter specifications and vehicle fitment support from NexAutoParts." };

  return publicPageMetadata({
    title: detail.title,
    description: `${detail.title}. Check filter dimensions, engine and exact vehicle fitment before ordering.`,
    path: `/oil-filters/${encodeURIComponent(detail.partNumber)}`,
    image: detail.imageUrl,
  });
}

export default async function OilFilterPage({ params }: { params: Promise<{ sku: string }> }) {
  const { sku } = await params;
  const detail = await getOilFilterBySku(sku);
  if (!detail) notFound();
  return <OilFilterProductView detail={detail} context={await readProductVehicleView(detail.partNumber)} />;
}
