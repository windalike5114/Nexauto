import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BulbProductView } from "@/components/bulb-product-view";
import { getBulbBySku } from "@/src/infrastructure/di/storefront-read";
import { publicPageMetadata } from '@/src/interface/seo';
import { readBulbVehicleView } from '@/src/infrastructure/di/product-detail';

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ sku: string }> }): Promise<Metadata> {
  const { sku } = await params;
  const detail = await getBulbBySku(sku);
  if (!detail) return { title: "Bulb not found" };
  const specifications = ['Bulb model', 'Voltage', 'Power']
    .flatMap(label => detail.specifications.filter(spec => spec.label === label).map(spec => spec.value));
  return publicPageMetadata({
    title: `${specifications.join(' ') || detail.sku} Light Bulbs NZ`,
    description: `${detail.subtitle}. Check the bulb model, base and pack quantity before ordering.`,
    path: `/bulbs/${encodeURIComponent(detail.sku)}`,
    image: detail.images[0],
  });
}

export default async function BulbPage({ params }: { params: Promise<{ sku: string }> }) {
  const { sku } = await params;
  const detail = await getBulbBySku(sku);
  if (!detail) notFound();
  const context = await readBulbVehicleView({sku:detail.sku,variantId:detail.variantId,category:'bulbs'});
  return <BulbProductView detail={detail} context={context} />;
}
