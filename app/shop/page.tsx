import type { Metadata } from "next";
import { StorefrontCatalogPage, type StorefrontParams } from "@/app/shop/catalogue-page";
import { cataloguePageMetadata,obsoleteCatalogueLocation } from '@/src/interface/seo';
import {permanentRedirect} from 'next/navigation';
import {appRoute} from '@/src/interface/navigation';
export const dynamic = "force-dynamic";
export async function generateMetadata({ searchParams }: { searchParams: Promise<StorefrontParams> }): Promise<Metadata> {
  return cataloguePageMetadata(await searchParams);
}
export default async function ShopPage({ searchParams }: { searchParams: Promise<StorefrontParams> }) {
  const params=await searchParams,location=obsoleteCatalogueLocation(params);
  if(location)permanentRedirect(appRoute(location));
  return <StorefrontCatalogPage params={params}/>;
}
