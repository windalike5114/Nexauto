import type { Metadata } from "next";
import type { StorefrontParams } from "@/app/shop/catalogue-page";
import {permanentRedirect} from 'next/navigation';
import {appRoute} from '@/src/interface/navigation';
import { cataloguePageMetadata,legacyCatalogueLocation } from '@/src/interface/seo';
export const dynamic = "force-dynamic";
export async function generateMetadata({ searchParams }: { searchParams: Promise<StorefrontParams> }): Promise<Metadata> {
  return cataloguePageMetadata(await searchParams);
}
export default async function PartsPage({ searchParams }: { searchParams: Promise<StorefrontParams> }) {
  permanentRedirect(appRoute(legacyCatalogueLocation(await searchParams)));
}
