import Image from "next/image";
import {Suspense} from 'react';
import {campaignState,isChristmasBulb} from "@/src/domain/campaign";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Disc3, Eye, Gauge, Headphones, Mail, PackageCheck, SearchCheck, Truck } from "lucide-react";
import { HomeNewsletterSignup } from "@/components/home-newsletter-signup";
import { HomeHeroCarousel } from "@/components/home-hero-carousel";
import { HomeProductTabs, type ProductTabGroup, type StorefrontProductCard } from "@/components/home-product-tabs";
import { ScrollReveal } from "@/components/scroll-reveal";
import { HomeVehicleFinder } from '@/components/catalogue';
import {formatMoney} from '@/src/interface/format';
import { productHref, productImage } from "@/src/interface/product-content";
import { wiperPairPricing } from "@/lib/domain/pricing";
import {readStorefrontHighlights} from '@/src/infrastructure/di/storefront-highlights';
import type { Product, WiperSet } from '@/src/domain/storefront';
import {frontWiperListingTitle} from '@/src/domain/storefront';
import { getWiperSetPreviewImage } from "@/lib/wiper-product-images";
import {appRoute} from '@/src/interface/navigation';
import { publicPageMetadata } from '@/src/interface/seo';
import { loadStorefrontCatalogue } from '@/src/infrastructure/di/catalogue-data';
import { orderHomeCollection } from '@/src/interface/home-collections';
import type { CatalogueEntry } from '@/src/domain/catalogue';

export const dynamic = "force-dynamic";
export const metadata: Metadata = publicPageMetadata({
    title: 'Wiper Blades & Auto Parts NZ',
    description: 'Shop front wiper pairs, oil filters, brake pads and light bulbs. Find parts for your vehicle with NexAutoParts fitment and installation support.',
    path: '/',
});
const needs = [
    { title: "Improve visibility", description: "Clearer wet-weather driving with correctly sized wipers.", href: "/shop?category=wipers", action: "Shop wipers", icon: Eye },
    { title: "Routine engine service", description: "Start with the vehicle, then confirm the engine-specific filter.", href: "/shop?category=filters", action: "Find filters", icon: Gauge },
    { title: "Brake wear or noise", description: "Check the axle position and exact vehicle application before ordering.", href: "/shop?category=brakes", action: "Find brake pads", icon: Disc3 }
];
const guides = [
    { title: "How to Find the Correct Wiper Size", href: "/blog/how-to-find-correct-wiper-blade-size" },
    { title: "How to Check if a Part Fits Your Vehicle", href: "/blog/how-to-check-if-an-auto-part-fits-your-vehicle" },
    { title: "Wiper Installation Guides", href: "/wiper-installation-guides" }
];
export default function HomePage() {
    return (<main className="bg-white">
      <HomeHeroCarousel />

      <Suspense fallback={<div className="min-h-64 animate-pulse bg-zinc-50" aria-label="Loading parts"/>}>
        <HomeVehicleFinder/>
      </Suspense>
      <Suspense fallback={null}><HomeDiscovery/></Suspense>

      <HomeServicePromises/>

      <section className="border-y border-black/10 bg-[#F8FAFC]">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <ScrollReveal><h2 className="text-3xl font-black">Guides</h2><div className="mt-5 grid gap-4 md:grid-cols-3">{guides.map((guide) => <Link prefetch={false} key={guide.href} href={appRoute(guide.href)} className="group rounded-xl border border-black/10 bg-white p-5 shadow-sm hover:-translate-y-0.5 hover:shadow-panel"><h3 className="mt-3 text-xl font-black">{guide.title}</h3><span className="mt-5 inline-flex items-center gap-2 text-sm font-black">Read guide <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1"/></span></Link>)}</div></ScrollReveal>
        </div>
      </section>

      <section className="bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8"><ScrollReveal><div className="relative overflow-hidden rounded-2xl bg-ink px-6 py-10 text-white shadow-panel sm:px-10 lg:px-12"><div className="absolute inset-0 opacity-20"><Image src="/home/parts-support-hero.png" alt="" fill className="object-cover" sizes="100vw"/></div><div className="relative max-w-2xl"><h2 className="mt-2 text-3xl font-black sm:text-4xl">Can’t find the exact part?</h2><p className="mt-3 text-base font-semibold leading-7 text-white/78">Send your vehicle, engine, chassis or existing part number. We will tell you what else is needed before suggesting a match.</p><Link prefetch={false} href="/contact" className="mt-6 inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-white px-5 font-black text-ink hover:bg-zinc-100">Request Fitment Help <ArrowRight className="h-4 w-4"/></Link></div></div></ScrollReveal></div>
      </section>

      <section className="bg-ink text-white"><div className="mx-auto grid max-w-7xl gap-6 px-4 py-10 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:px-8"><div><h2 className="inline-flex items-center gap-2 text-3xl font-black"><Mail className="h-5 w-5"/> Keep in the Loop</h2><p className="mt-3 text-sm font-bold leading-6 text-white/70">Product updates, fitment tips and useful maintenance guides.</p></div><div className="rounded-2xl border border-white/10 bg-white/8 p-5"><HomeNewsletterSignup /></div></div></section>
    </main>);
}
function HomeDiscovery() {
  return <><HomeProductContent/><HomeMaintenanceNeeds/></>;
}
function DealBanner({ title, description, href, action, image }: {
    title: string;
    description: string;
    href: string;
    action: string;
    image: string;
}) {
    return <article className="group relative isolate min-h-[300px] overflow-hidden rounded-2xl bg-ink text-white shadow-panel"><Image src={image} alt="" fill className="-z-20 object-contain object-right p-4 opacity-75 transition duration-500 group-hover:scale-[1.03] sm:p-7" sizes="(min-width: 1024px) 50vw, 100vw"/><div className="absolute inset-0 -z-10 bg-gradient-to-r from-black via-black/90 to-black/20"/><div className="flex min-h-[300px] max-w-[70%] flex-col justify-center p-6 sm:p-8"><h3 className="mt-3 text-2xl font-black leading-tight sm:text-3xl">{title}</h3><p className="mt-3 text-sm font-semibold leading-6 text-white/72">{description}</p><Link prefetch={false} href={appRoute(href)} className="mt-6 inline-flex w-fit items-center gap-2 rounded-lg bg-white px-4 py-3 text-sm font-black text-ink hover:bg-zinc-100">{action} <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1"/></Link></div></article>;
}
function TrustCard({ icon, title }: {
    icon: React.ReactNode;
    title: string;
}) {
    return <ScrollReveal><article className="h-full rounded-xl border border-black/10 bg-white p-5"><span className="grid h-10 w-10 place-items-center rounded-lg bg-signal text-white">{icon}</span><h3 className="mt-4 text-lg font-black">{title}</h3></article></ScrollReveal>;
}
async function HomeProductContent() {
    const result = await readStorefrontHighlights(false);
    if (!result.ok) return null;
    const {wiperSets, products} = result.value;
    const catalogue = await loadStorefrontCatalogue();
    const productGroups = buildProductGroups(wiperSets, products, catalogue);
    const featuredWiper = preferredWipers(wiperSets, 1)[0];
    const bulbBundle = products.find(item => item.slug === 'h11-headlight-license-plate-bulb-bundle');
    return <>
      {!campaignState().active && (featuredWiper || bulbBundle) ? <HomeDeals featuredWiper={featuredWiper} bulbBundle={bulbBundle}/> : null}
      {productGroups.some(group => group.items.length > 0) ? <HomeFeaturedProducts productGroups={productGroups}/> : null}
    </>;
}
function buildProductGroups(wiperSets: WiperSet[], products: Product[], catalogue: CatalogueEntry[]): ProductTabGroup[] {
    const sellableProducts = products.filter((item) => !["vehicle-fit-battery", "vehicle-fit-oil-filter"].includes(item.slug));
    const featuredWiperCards = orderHomeCollection(wiperSets.map(item => toWiperCard(item)),catalogue);
    const productCards = orderHomeCollection(sellableProducts.map(item => toProductCard(item)),catalogue);
    const bulbBundle = sellableProducts.find((item) => item.slug === "h11-headlight-license-plate-bulb-bundle");
    const active = campaignState().active;
    const dealWipers = orderHomeCollection(wiperSets.map(item => toWiperCard(item,active ? undefined : "Weekly deal")),catalogue).slice(0,3);
    const dealProducts = active
      ? productCards.filter(item => isChristmasBulb(item)).slice(0, 5)
      : bulbBundle ? [toProductCard(bulbBundle, "Bundle offer")] : [];
    return [
        { id: "featured", label: "Featured", items: [...featuredWiperCards.slice(0, 3), ...productCards.slice(0, 3)].slice(0, 6) },
        { id: "new", label: "New Arrivals", items: productCards.slice(0, 8) },
        { id: "deals", label: campaignState().active?campaignState().label:"Weekly Deals", items: [...dealWipers, ...dealProducts].slice(0, 8) }
    ];
}
function preferredWipers(wiperSets: WiperSet[], limit: number) {
    const preferredSkus = ["WPFP1824", "WPFP1622", "WPFP1626", "WPFP2024", "WPFP1826", "WPFP2022"];
    const preferred = preferredSkus.map((sku) => wiperSets.find((item) => item.sku === sku)).filter((item): item is WiperSet => Boolean(item));
    return [...preferred, ...wiperSets.filter((item) => !preferredSkus.includes(item.sku))].slice(0, limit);
}
function toWiperCard(item: WiperSet, badge?: string): StorefrontProductCard {
    return { id: item.id, sku:item.sku,category:"wiper",regularPrice:item.regularPrice, href: `/wipers/${item.sku}`, image: getWiperSetPreviewImage(item), eyebrow: "Wiper Blades", title: frontWiperListingTitle(item), price: item.price, compareAtPrice: item.compareAtPrice, purchasable:item.purchasable,outOfStock:item.inventoryQuantity===0,badge };
}
function toProductCard(item: Product, badge?: string): StorefrontProductCard {
    return {
        id: item.id, sku:item.sku,
        href: productHref(item),
        image: productImage(item),
        eyebrow: getProductCategoryLabel(item.category),
        title: item.name,
        price: item.price,
        purchasable: item.purchasable,
        outOfStock: item.inventoryQuantity===0,
        category:item.category,compareAtPrice:item.compareAtPrice,regularPrice:item.regularPrice,
        badge: badge ?? (item.purchasable ? undefined : "Coming soon")
    };
}
function getProductCategoryLabel(category: string) {
    if (category === "battery")
        return "Batteries";
    if (category === "filter")
        return "Oil Filters";
    if (category === "bulb")
        return "Light Bulbs";
    if (category === "suspension")
        return "Suspension Parts";
    if (category === "wiper")
        return "Rear Wipers";
    return "Auto Parts";
}



function HomeServicePromises(){
  return (<section className="bg-white">
        <div className="mx-auto grid max-w-7xl gap-4 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8 lg:py-14">
          <TrustCard icon={<SearchCheck className="h-5 w-5"/>} title="Fitment support"/>
          <TrustCard icon={<PackageCheck className="h-5 w-5"/>} title="Product details"/>
          <TrustCard icon={<Truck className="h-5 w-5"/>} title="NZ-wide delivery"/>
          <TrustCard icon={<Headphones className="h-5 w-5"/>} title="Local help"/>
        </div>
      </section>);
}



function HomeMaintenanceNeeds(){
  return (<section className="border-y border-black/10 bg-[#F8FAFC]">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <ScrollReveal><h2 className="mt-2 text-3xl font-black sm:text-4xl">What does your car need today?</h2></ScrollReveal>
          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {needs.map((need, index) => {
            const Icon = need.icon;
            return <ScrollReveal key={need.title} delayMs={index * 60}><Link prefetch={false} href={appRoute(need.href)} className="group block h-full rounded-xl border border-black/10 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:border-signal/40 hover:shadow-panel"><span className="grid h-11 w-11 place-items-center rounded-lg bg-ink text-white"><Icon className="h-5 w-5"/></span><h3 className="mt-5 text-xl font-black">{need.title}</h3><p className="mt-2 min-h-[72px] text-sm font-semibold leading-6 text-steel">{need.description}</p><span className="mt-5 inline-flex items-center gap-2 text-sm font-black text-signal">{need.action} <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1"/></span></Link></ScrollReveal>;
        })}
          </div>
        </div>
      </section>);
}


type HomeFeaturedProductsProps={
  productGroups:ProductTabGroup[];
};
function HomeFeaturedProducts({productGroups}:HomeFeaturedProductsProps){
  return (<section className="bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <ScrollReveal><h2 className="text-3xl font-black sm:text-4xl">Shop products</h2></ScrollReveal>
          <ScrollReveal delayMs={80} className="mt-7"><HomeProductTabs groups={productGroups}/></ScrollReveal>
        </div>
      </section>);
}


type HomeDealsProps={
  featuredWiper:WiperSet | undefined;
  bulbBundle:Product | undefined;
};
function HomeDeals({featuredWiper,bulbBundle}:HomeDealsProps){
  if(campaignState().active)return null;
  return (<section className="border-y border-black/10 bg-[#F3F5F7]">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <ScrollReveal>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div><h2 className="text-3xl font-black sm:text-4xl">Weekly Deals</h2></div>
              <Link prefetch={false} href="/specials" className="inline-flex items-center gap-2 text-sm font-black text-ink hover:text-signal">View All Weekly Deals <ArrowRight className="h-4 w-4"/></Link>
            </div>
          </ScrollReveal>
          <div className="mt-7 grid gap-4 lg:grid-cols-2">
            {featuredWiper ? <ScrollReveal><DealBanner title={`Two front wiper pairs for ${formatMoney(wiperPairPricing.bundleTotals[2])}`} description={`Choose any two eligible front wiper pairs. Save ${formatMoney(wiperPairPricing.salePrice * 2 - wiperPairPricing.bundleTotals[2])} against two current single-pair prices.`} href="/parts?category=wipers" action="Choose my wipers" image={getWiperSetPreviewImage(featuredWiper)}/></ScrollReveal> : null}
            {bulbBundle ? <ScrollReveal delayMs={80}><DealBanner title={bulbBundle.name} description={`4 × H11 + licence plate bulbs · ${formatMoney(bulbBundle.price)}`} href={`/products/${bulbBundle.slug}`} action="View bulb bundle" image={productImage(bulbBundle)}/></ScrollReveal> : null}
          </div>
        </div>
      </section>);
}
