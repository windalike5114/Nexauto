import {ChevronDown} from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound,permanentRedirect } from "next/navigation";
import {appRoute} from '@/src/interface/navigation';
import { CheckCircle2 } from "lucide-react";
import {WiperPurchase} from "@/components/wiper-purchase";
import { WiperProductGallery } from "@/components/wiper-product-gallery";
import {getWiperSetPreviewImage} from '@/lib/wiper-product-images';
import {CampaignBadge,CampaignProductPrice} from '@/components/campaign';
import { blobMediaAssets } from "@/src/interface/media";
import { wiperPairPricing } from "@/lib/domain/pricing";
import { getWiperRearAddonById, getWiperSetBySku } from "@/src/infrastructure/di/storefront-read";
import { readStoredVehicleContext } from '@/lib/server/vehicle-context';
import { resolveVehicleSelection } from '@/lib/server/resolve-vehicle-selection';
import { matchStorefrontCatalogue } from '@/src/infrastructure/di/catalogue-data';
import { ProductVehicleFitment } from '@/components/product-vehicle-fitment';
import {readWiperRearSelection} from '@/src/infrastructure/di/wiper-purchase';
import { MarketingEventTracker } from '@/components/marketing';
import { marketingProduct } from '@/src/domain/marketing';
import { publicPageMetadata, productStructuredData,alternateProductLocation } from '@/src/interface/seo';
import { SeoStructuredData } from '@/components/seo-structured-data';

import type {VehicleSelection,VehicleContext} from "@/src/domain/vehicle";
import type {WiperSet,WiperRearAddon} from "@/src/domain/storefront";
import {frontWiperTitle,frontWiperLengthLabel,frontWiperCatalogueAttributes} from '@/src/domain/storefront';
import {frontWiperFitmentProduct} from '@/src/domain/fitment';

export const dynamic = "force-dynamic";

type WiperSkuSearchParams = {
  vehicle?: string;
  applicationId?: string;
  applicationKind?: "legacy" | "canonical";
  make?: string;
  model?: string;
  year?: string;
  bodyChassis?: string;
  rearAddonId?: string;
};

const productGalleryImages = ["nexautowiper1", "nexautowiper2", "nexautowiper3", "nexautowiper4", "nexautowiper5"];
const adapterImageNames = ["nexautoclip1", "nexautoclip11", "nexautoclip13", "nexautoclip2", "nexautoclip4", "nexautoclip7", "nexautoclip8"];

export async function generateMetadata({ params }: { params: Promise<{ sku: string }> }): Promise<Metadata> {
  const { sku } = await params;
  const wiperSet = await getWiperSetBySku(decodeURIComponent(sku));

  if (!wiperSet) {
    return {
      title: "Premium Windscreen Wiper Blades",
      description: "Find premium windscreen wiper blades for New Zealand vehicles with NexAutoParts."
    };
  }

  const title = getWiperSetTitle(wiperSet);

  return publicPageMetadata({
    title: `${frontWiperLengthLabel(wiperSet)} ${frontWiperTitle(wiperSet)} NZ`,
    description: `${title}. Vehicle fitment support, installation guides and Auckland dispatch.`,
    path: `/wipers/${encodeURIComponent(wiperSet.sku)}`,
    image: getWiperSetPreviewImage(wiperSet),
  });
}

export default async function WiperSkuPage({
  params,
  searchParams
}: {
  params: Promise<{ sku: string }>;
  searchParams: Promise<WiperSkuSearchParams>;
}) {
  const [{ sku }, query] = await Promise.all([params, searchParams]);
  const [wiperSet, requestedRearAddon] = await Promise.all([
    getWiperSetBySku(decodeURIComponent(sku)),
    getWiperRearAddonById(query.rearAddonId)
  ]);

  if (!wiperSet) notFound();

  const location=alternateProductLocation(decodeURIComponent(sku),wiperSet.sku,query);
  if(location)permanentRedirect(appRoute(location));

  const selected = await readStoredVehicleContext();
  const {resolved,fitmentStatus,fitmentCondition}=await loadWiperProductFitment(wiperSet,selected);
  const rearSelection=!query.rearAddonId&&resolved?await readWiperRearSelection(resolved.applications.map(row=>row.id),frontWiperFitmentProduct(wiperSet)):null;
  const rearAddon=requestedRearAddon??(rearSelection?.ok?rearSelection.value:null);
  const title = getWiperSetTitle(wiperSet);
  const images = wiperSet.setType === 'front_single' ? [getWiperSetPreviewImage(wiperSet)] : productGalleryImages.map(getImageUrl);
  const galleryImages = images.map((src) => ({
    src,
    alt: `${title} product image`
  }));

  return (
    <WiperProductLayout galleryImages={galleryImages} wiperSet={wiperSet} selected={selected} fitmentStatus={fitmentStatus} fitmentCondition={fitmentCondition} rearAddon={rearAddon} rearFits={Boolean(rearSelection?.ok&&rearSelection.value)} resolved={resolved}/>
  );
}



function getImageUrl(name: string) {
  const image = blobMediaAssets.images.find((asset) => asset.name === name);
  if (!image) throw new Error(`Missing Blob image asset: ${name}`);
  return image.url;
}

function getWiperSetTitle(wiperSet:WiperSet) {
  return `${frontWiperTitle(wiperSet)} - ${frontWiperLengthLabel(wiperSet)}`;
}

function SpecificationRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-4 border-b border-black/10 px-4 py-3 last:border-b-0 odd:bg-zinc-50">
      <dt className="font-black text-ink">{label}</dt>
      <dd className="text-right text-steel">{value}</dd>
    </div>
  );
}

function FeatureCard({ title, text }: { title: string; text: string }) {
  return (
    <article className="rounded-lg border border-black/10 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-panel">
      <div className="grid h-9 w-9 place-items-center rounded-full bg-signal text-white">
        <CheckCircle2 className="h-5 w-5" />
      </div>
      <h3 className="mt-4 text-lg font-black">{title}</h3>
      <p className="mt-3 text-sm font-bold leading-7 text-steel">{text}</p>
    </article>
  );
}

function InfoTile({ title, text, href }: { title: string; text: string; href?: "/shop?category=wipers" }) {
  const content = (
    <article className="h-full rounded-lg border border-black/10 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <h3 className="font-black">{title}</h3>
      <p className="mt-2 text-sm font-bold leading-6 text-steel">{text}</p>
    </article>
  );

  return href ? <Link href={href}>{content}</Link> : content;
}

function AccordionItem({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group p-5">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 font-black">
        {title}
        <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-steel transition-transform group-open:rotate-180"/>
      </summary>
      <div className="mt-3 text-sm font-bold leading-7 text-steel">{children}</div>
    </details>
  );
}

const productFaqs = [
  {
    question: "Does this include both front blades?",
    answer: "Yes. One driver-side and one passenger-side blade are included."
  },
  {
    question: "Do I need to select an adapter?",
    answer: "The adapter is matched to your selected vehicle. You do not need to choose an adapter separately."
  },
  {
    question: "Can I install the wipers myself?",
    answer: "Most installations require no specialist tools. View our Installation Guide Centre for instructions."
  }
];

function toMillimetres(lengthIn: number) {
  return Math.round(lengthIn * 25.4);
}



function WiperProductQuestions({single}:{single:boolean}){
  return (<section className="border-t border-black/10 bg-white">
        <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="mt-6 divide-y divide-black/10 overflow-hidden rounded-lg border border-black/10 bg-white">
            <AccordionItem title="Installation">
              Most installations require no specialist tools. Use the Installation Guide Centre to match your adapter style and follow the fitting steps.
              <Link href="/wiper-installation-guides" className="mt-3 flex min-h-11 w-fit items-center font-bold text-signal underline">
                Installation guide
              </Link>
            </AccordionItem>
            <AccordionItem title="Shipping">
              Standard NZ shipping is currently waived as a launch promotion. Orders ship from Auckland.
              <Link href="/faq#shipping" className="mt-3 flex min-h-11 w-fit items-center font-bold text-signal underline">
                Shipping FAQs
              </Link>
            </AccordionItem>
            <AccordionItem title="Returns & Warranty">
              Includes a 12-month warranty. Contact us before installation if you believe the product is not suitable for your vehicle.
              <Link href="/faq#returns-warranty" className="mt-3 flex min-h-11 w-fit items-center font-bold text-signal underline">
                Returns &amp; Warranty FAQs
              </Link>
            </AccordionItem>
            {productFaqs.map((entry,index) => {
              const faq=single&&index===0?{question:'Does this include one front blade?',answer:'Yes. This pack contains one front blade for vehicles with a single front wiper.'}:entry;
              return (
              <AccordionItem key={faq.question} title={faq.question}>
                {faq.answer}
              </AccordionItem>
            );})}
          </div>
        </div>
      </section>);
}



function WiperInstallationSupport(){
  return (<section className="border-t border-black/10 bg-[#F8FAFC]">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-10 sm:px-6 sm:py-12 lg:grid-cols-[1fr_360px] lg:items-center lg:px-8">
          <div>
            
            <h2 className="mt-3 text-2xl font-black sm:text-3xl">Need Help Installing Your Wipers?</h2>
            
          </div>
          <div>
            <Link href="/wiper-installation-guides" className="inline-flex h-12 w-full items-center justify-center rounded bg-signal px-5 font-black text-white transition hover:-translate-y-0.5 hover:bg-red-700 sm:w-auto">
              View Installation Guides
            </Link>
          </div>
        </div>
      </section>);
}


type WiperAdapterExamplesProps={
  resolved:VehicleSelection | null;
};
function WiperAdapterExamples({resolved}:WiperAdapterExamplesProps){
  return (<section className="border-t border-black/10 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="mb-6 max-w-3xl">
            
            <h2 className="mt-3 text-3xl font-black">{resolved ? "Correct Adapter Included" : "Adapter Confirmed With Vehicle"}</h2>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {adapterImageNames.map((name, index) => (
            <article key={name} className="relative aspect-[4/3] min-w-[58%] overflow-hidden rounded-lg border border-black/10 bg-white shadow-sm min-[430px]:min-w-[42%] sm:min-w-[220px] lg:min-w-0 lg:flex-1">
                <Image
                  src={getImageUrl(name)}
                  alt={`Common wiper arm adapter style ${index + 1}`}
                  fill
                  className="object-contain p-5"
                  sizes="(min-width: 1024px) 14vw, 42vw"
                />
              </article>
            ))}
          </div>
          <p className="mt-4 text-xs font-bold text-steel">Example adapter styles</p>
        </div>
      </section>);
}



function WiperProductBenefits(){
  return (<section className="border-t border-black/10 bg-[#F8FAFC]">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
          <div className="grid gap-4 md:grid-cols-3">
            <FeatureCard title="Smooth & Quiet" text="Designed for consistent wiping with reduced noise, skipping and vibration." />
            <FeatureCard title="Even Windscreen Contact" text="The flexible internal structure helps distribute pressure across the blade for consistent contact with the windscreen." />
            <FeatureCard title="Built for NZ Conditions" text="Reliable performance through rain, heat, cold weather and daily driving." />
          </div>
        </div>
      </section>);
}


type WiperProductSpecificationsProps={
  wiperSet:WiperSet;
};
function WiperProductSpecifications({wiperSet}:WiperProductSpecificationsProps){
  return (<section className="border-t border-black/10 bg-white">
        <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <div className="mb-4">
            <h2 className="text-2xl font-black sm:text-3xl">Product Specifications</h2>
          </div>
          <dl className="overflow-hidden rounded-lg border border-black/10 text-sm font-bold">
            <SpecificationRow label={wiperSet.passengerLengthIn===null?'Blade length':'Long blade'} value={`${wiperSet.driverLengthIn}\" / ${toMillimetres(wiperSet.driverLengthIn)} mm`} />
            {wiperSet.passengerLengthIn!==null?<SpecificationRow label="Short blade" value={`${wiperSet.passengerLengthIn}\" / ${toMillimetres(wiperSet.passengerLengthIn)} mm`} />:null}
            <SpecificationRow label="Pack" value={wiperSet.setType==='front_single'?'1 front blade':'1 driver-side blade + 1 passenger-side blade'} />
            <SpecificationRow label="SKU" value={wiperSet.sku} />
          </dl>
        </div>
      </section>);
}


type WiperProductLayoutProps={
  galleryImages:{ src: string; alt: string; }[];
  wiperSet:WiperSet;
  selected:VehicleContext | null;
  fitmentStatus:string;
  fitmentCondition:string | undefined;
  rearAddon:WiperRearAddon | null;
  rearFits:boolean;
  resolved:VehicleSelection | null;
};
function WiperProductLayout({galleryImages,wiperSet,selected,fitmentStatus,fitmentCondition,rearAddon,rearFits,resolved}:WiperProductLayoutProps){
  return (<main>
      <WiperSearchData wiperSet={wiperSet} images={galleryImages.map(image => image.src)} />
      <MarketingEventTracker event={marketingProduct(wiperSet.sku,wiperSet.price)}/>
      <section className="mx-auto grid max-w-7xl grid-cols-1 gap-5 px-4 py-5 sm:px-6 sm:py-6 lg:grid-cols-[1.15fr_0.85fr] lg:gap-8 lg:px-8">
        <div className="relative space-y-4 lg:sticky lg:top-28 lg:self-start">
          <CampaignBadge product={{sku:wiperSet.sku}}/>
          <WiperProductGallery images={galleryImages} />
        </div>

        <WiperPurchaseDetails wiperSet={wiperSet} selected={selected} fitmentStatus={fitmentStatus} fitmentCondition={fitmentCondition} rearAddon={rearAddon} rearFits={rearFits} resolved={resolved}/>
      </section>

      <WiperProductSpecifications wiperSet={wiperSet}/>

      <WiperProductBenefits/>

      <WiperAdapterExamples resolved={resolved}/>

      <WiperInstallationSupport/>

      <WiperProductQuestions single={wiperSet.setType==='front_single'}/>

      <section className="border-t border-black/10 bg-[#F8FAFC]">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <InfoTile title="Related products" text="Browse compatible front wiper blade pair combinations." href="/shop?category=wipers" />
        </div>
      </section>
    </main>);
}

function WiperSearchData({ wiperSet, images }: { wiperSet: WiperSet; images: string[] }) {
  const data = productStructuredData({
    name: getWiperSetTitle(wiperSet),
    description: wiperSet.setType==='front_single'?'One front wiper blade for a single-wiper vehicle.':'One driver-side and one passenger-side front wiper blade.',
    sku: wiperSet.sku,
    category: 'Wiper Blades',
    path: `/wipers/${encodeURIComponent(wiperSet.sku)}`,
    images,
    price: wiperSet.price,
    purchasable: wiperSet.purchasable,
    inventoryQuantity: wiperSet.inventoryQuantity,
  });
  return <SeoStructuredData data={data} />;
}

async function loadWiperProductFitment(wiperSet:WiperSet,selected:VehicleContext|null){
  let resolved: Awaited<ReturnType<typeof resolveVehicleSelection>> = null;
  let fitmentStatus = 'not-listed';
  let fitmentCondition:string|undefined;
  try {
    resolved = await resolveVehicleSelection(selected);
    if(resolved){
      const [entry]=await matchStorefrontCatalogue([{id:wiperSet.id,sku:wiperSet.sku,name:wiperSet.name,category:'wipers',price:wiperSet.price,image:'',href:'',purchasable:wiperSet.purchasable,attributes:frontWiperCatalogueAttributes(wiperSet)}],resolved.vehicle,resolved.applications);
      fitmentStatus=entry?.status??'unavailable';
      fitmentCondition=entry?.condition;
    }
  } catch { fitmentStatus='unavailable'; }
  return {resolved,fitmentStatus,fitmentCondition};
}


type WiperPurchaseDetailsProps={
  wiperSet:WiperSet;
  selected:VehicleContext | null;
  fitmentStatus:string;
  fitmentCondition:string | undefined;
  rearAddon:WiperRearAddon | null;
  rearFits:boolean;
  resolved:VehicleSelection | null;
};
function WiperPurchaseDetails({wiperSet,selected,fitmentStatus,fitmentCondition,rearAddon,rearFits,resolved}:WiperPurchaseDetailsProps){
  return (<section className="space-y-4">
          <div>
            
            <h1 className="text-2xl font-black leading-tight sm:text-4xl">{frontWiperTitle(wiperSet)}</h1>
            <p className="mt-2 text-xl font-black text-ink sm:text-2xl">
              {frontWiperLengthLabel(wiperSet)}
            </p>
            <p className="mt-3 text-sm font-medium text-steel">SKU: {wiperSet.sku}</p>
            <div className="mt-4 flex flex-wrap items-end gap-3">
              {!wiperSet.purchasable ? (
                <span className="rounded bg-amber-100 px-3 py-1 text-xs font-black uppercase tracking-[0.14em] text-amber-900">{wiperSet.inventoryQuantity===0?'Out of stock':'Coming soon'}</span>
              ) : null}
              <CampaignProductPrice product={{...wiperSet,frontPair:wiperSet.setType==='front_pair',compareAtPrice:wiperSet.compareAtPrice??(wiperSet.setType==='front_single'?45:wiperPairPricing.compareAtPrice)}}/>
            </div>
          </div>

          <ProductVehicleFitment checkedVehicle={selected} status={fitmentStatus} condition={fitmentCondition}/>

          {wiperSet.purchasable ? (
            <WiperPurchase pair={wiperSet} rear={rearAddon} rearFits={rearFits} checkedVehicle={resolved?.vehicle??null} status={fitmentStatus} condition={fitmentCondition}/>
          ) : (
            <section className="rounded-lg border border-amber-300 bg-amber-50 p-5">
              <p className="text-sm font-black text-ink">{wiperSet.inventoryQuantity===0?'Out of stock':'Currently unavailable'}</p>
              {wiperSet.inventoryQuantity===0?<button type="button" disabled className="mt-3 min-h-12 w-full rounded bg-zinc-300 px-4 py-3 text-sm font-black text-zinc-600">Out of stock</button>:null}
              <Link
                href={`/contact?part=${encodeURIComponent(wiperSet.name)}`}
                className="mt-4 inline-flex h-11 items-center justify-center rounded bg-ink px-4 text-sm font-black text-white transition hover:-translate-y-0.5 hover:bg-black"
              >
                Ask about this product
              </Link>
            </section>
          )}


        </section>);
}
