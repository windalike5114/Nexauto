import type { MetadataRoute } from "next";
import { blogArticles } from "@/lib/blog";
import { listBrakePadCatalogSkus } from "@/lib/queries/brake-pad-catalog";
import { listOilFilterCatalogSkus } from "@/lib/queries/oil-filter-catalog";
import { listWiperSets } from "@/src/infrastructure/di/storefront-read";
import { listBulbCatalogSkus } from "@/src/infrastructure/di/storefront-read";
import { siteUrl } from '@/src/interface/seo';
import {getCommercialOffers} from '@/lib/queries/commercial-products';
import {isPublicCommercialOffer} from '@/src/domain/commerce';

// Product visibility is read from the live catalogue with server-only runtime credentials.
export const dynamic = "force-dynamic";

const staticRoutes = [
  "",
  "/shop",
  "/shop?category=wipers",
  "/shop?category=filters",
  "/shop?category=brakes",
  "/shop?category=bulbs",
  "/specials",
  "/products/universal-wiper-blade",
  "/about",
  "/contact",
  "/blog",
  "/faq",
  "/wiper-installation-guides",
  "/policy",
  "/shipping",
  "/returns",
  "/warranty",
  "/privacy",
  "/terms"
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticEntries = staticRoutes.map((route) => ({
    url: `${siteUrl}${route}`,
    changeFrequency: route === "" ? "weekly" : "monthly",
    priority: route === "" ? 1 : route === "/shop" ? 0.8 : 0.6
  })) satisfies MetadataRoute.Sitemap;

  const blogEntries = blogArticles.map((article) => ({
    url: `${siteUrl}/blog/${article.slug}`,
    lastModified: new Date(`${article.publishedAt}T12:00:00Z`),
    changeFrequency: "monthly",
    priority: 0.65
  })) satisfies MetadataRoute.Sitemap;

  const oilFilters=listOilFilterCatalogSkus(),brakePads=listBrakePadCatalogSkus();
  const [wipers, bulbs,offers] = await Promise.all([wiperEntries(), listBulbCatalogSkus(),getCommercialOffers([...oilFilters,...brakePads])]);
  const publicSkus=new Set(offers.filter(isPublicCommercialOffer).map(offer=>offer.sku));
  return [...staticEntries, ...blogEntries, ...wipers,
    ...skuEntries('oil-filters', oilFilters.filter(sku=>publicSkus.has(sku))),
    ...skuEntries('brake-pads', brakePads.filter(sku=>publicSkus.has(sku))), ...skuEntries('bulbs', bulbs)];
}
function skuEntries(prefix: string, skus: string[]): MetadataRoute.Sitemap {
  return skus.map(sku => ({
    url: `${siteUrl}/${prefix}/${encodeURIComponent(sku)}`,
    changeFrequency: 'weekly',
    priority: 0.7,
  }));
}
async function wiperEntries(): Promise<MetadataRoute.Sitemap> {
  try {
    return skuEntries('wipers', (await listWiperSets()).map(set => set.sku));
  } catch {
    return [];
  }
}
