import type { Metadata } from "next";
import {Suspense} from 'react';
import {CampaignBoundary} from '@/components/campaign';
import { CartProvider } from "@/components/cart";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { VehicleSelectionBar } from "@/components/vehicle-selection-bar";
import {SiteBreadcrumbs} from '@/components/site-breadcrumbs';
import { VehicleContextProvider } from '@/components/vehicle-context';
import { readVehicleContextState } from '@/lib/server/vehicle-context';
import { MarketingProvider } from '@/components/marketing';
import { requestMarketingSettings } from '@/src/infrastructure/di/marketing';
import { organizationStructuredData } from '@/src/interface/seo';
import { SeoStructuredData } from '@/components/seo-structured-data';
import { SiteAnalyticsObserver } from '@/components/site-analytics';
import { StorefrontChrome } from '@/components/storefront-chrome';
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "NexAutoParts | Quality Auto Parts for New Zealand Drivers",
    template: "%s | NexAutoParts"
  },
  description:
    "Find quality replacement auto parts with confidence. NexAutoParts helps New Zealand drivers choose compatible wiper blades and essential maintenance parts.",
  metadataBase: new URL("https://nexautoparts.co.nz"),
  other: {
    "facebook-domain-verification": "cl9lw7l98uhlhkv56hdynkjk5397pc"
  },
  icons: {
    icon: [
      { url: "/favicon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/favicon-64.png", sizes: "64x64", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" }
    ],
    shortcut: "/favicon-48.png",
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }]
  }
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const bootstrap=await readVehicleContextState();
  return (
    <html lang="en">
      <body>
        <SeoStructuredData data={organizationStructuredData()} />
        <MarketingProvider settings={await requestMarketingSettings()}><VehicleContextProvider bootstrap={bootstrap}><CartProvider>
          <div className="min-h-screen">
            <CampaignBoundary/>
            <StorefrontChrome>
              <SiteHeader />
              <Suspense fallback={null}><SiteBreadcrumbs/></Suspense>
              <VehicleSelectionBar />
            </StorefrontChrome>
            {children}
            <StorefrontChrome>
              <SiteFooter />
              <SiteAnalyticsObserver />
            </StorefrontChrome>
          </div>
        </CartProvider></VehicleContextProvider></MarketingProvider>
      </body>
    </html>
  );
}
