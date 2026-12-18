import type { MetadataRoute } from "next";
import { publicCrawlerRules, siteUrl } from '@/src/interface/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: publicCrawlerRules(),
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
