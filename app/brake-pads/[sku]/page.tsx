import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BrakePadProductView } from "@/components/brake-pad-product-view";
import { getBrakePadBySlugOrPartNumber } from "@/lib/queries/brake-pad-catalog";
import { readProductVehicleView } from '@/src/infrastructure/di/product-detail';
import { publicPageMetadata } from '@/src/interface/seo';

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ sku: string }> }): Promise<Metadata> {
  const { sku } = await params;
  const detail = await getBrakePadBySlugOrPartNumber(sku);
  if (!detail) {
    return {
      title: "Brake Pads",
      description: "Brake-pad dimensions and vehicle fitment support from NexAutoParts."
    };
  }

  return publicPageMetadata({
    title: detail.title,
    description: `${detail.supplierRef || detail.partNumber} brake pad set. Check dimensions, axle position and exact vehicle fitment before ordering.`,
    path: `/brake-pads/${encodeURIComponent(detail.partNumber)}`,
    image: detail.imageUrl,
  });
}

export default async function BrakePadPage({ params }: { params: Promise<{ sku: string }> }) {
  const { sku } = await params;
  const detail = await getBrakePadBySlugOrPartNumber(sku);
  if (!detail) notFound();
  return <BrakePadProductView detail={detail} context={await readProductVehicleView(detail.partNumber)} />;
}
