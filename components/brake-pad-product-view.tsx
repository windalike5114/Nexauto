import {ChevronDown} from "lucide-react";
import { BrakePadProductGallery } from "@/components/brake-pad-product-gallery";
import { BrakePadPurchase } from "@/components/brake-pad-purchase";
import {
  formatBrakePadDimension,
  type BrakePadDetail,
  type BrakePadFitment
} from "@/lib/brake-pad";
import {CampaignProductPrice,CampaignBadge} from '@/components/campaign';
import type { ProductVehicleView } from '@/src/interface/product-detail';
import { productStructuredData } from '@/src/interface/seo';
import { SeoStructuredData } from './seo-structured-data';
import {productCrossReferences} from '@/src/domain/catalogue';
import {ProductCrossReferences} from './product-cross-references';
import { MarketingEventTracker } from './marketing';
import { marketingProduct } from '@/src/domain/marketing';
import { catalogueDisplayTitle } from '@/src/interface/catalogue';

type ProductViewProps = { detail: BrakePadDetail; context: ProductVehicleView };

export function BrakePadProductView({ detail,context }: ProductViewProps) {
  return <main>
    <MarketingEventTracker event={marketingProduct(detail.partNumber,detail.variant.price)}/>
    <BrakePadStructuredData detail={detail} />
    <BrakePadOverview detail={detail} context={context} />
    <BrakePadSpecifications detail={detail} />
  </main>;
}

function BrakePadStructuredData({detail}:{detail:BrakePadDetail}) {
  const jsonLd = productStructuredData({
    name: detail.title,
    sku: detail.partNumber,
    category: "Brake Pads",
    path: `/brake-pads/${encodeURIComponent(detail.partNumber)}`,
    images: [detail.imageUrl],
    description: detail.title,
    price: detail.variant.price,
    
    purchasable: detail.commercial.purchasable,
    inventoryQuantity: detail.commercial.inventoryQuantity,
  });
  return <SeoStructuredData data={jsonLd} />;
}

function BrakePadHeading({detail}:{detail:BrakePadDetail}) {
  const displayTitle=catalogueDisplayTitle(detail.title,'brakes');
  return (<header>
            
            <h1 className="text-2xl font-black leading-tight text-ink sm:text-4xl">{displayTitle.title}</h1>
            {displayTitle.subtitle ? (
              <p className="mt-2 text-sm font-normal leading-6 text-steel sm:text-base">{displayTitle.subtitle}</p>
            ) : null}
            <div className="mt-3 space-y-0.5 text-sm font-bold text-steel">
              <p>SKU: {detail.partNumber}</p>
              <ProductCrossReferences values={productCrossReferences(detail.partNumber,[detail.supplierRef])}/>
            </div>
            <div className="mt-4">
              <CampaignProductPrice product={{...detail.variant,category:'brake-pad'}}/>
            </div>
          </header>);
}

function BrakePadOverview({detail,context}:ProductViewProps) {
  const {vehicle,vehicleLabel,vehicleDetail,vehicleFitmentStatus,vehicleFitmentCondition}=context;
  return (<section className="mx-auto grid max-w-7xl gap-5 px-4 py-5 sm:px-6 sm:py-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-8 lg:px-8">
        <div className="relative space-y-4 lg:sticky lg:top-28 lg:self-start"><CampaignBadge product={{category:'brake-pad'}}/>
          <BrakePadProductGallery
            items={[{ src: detail.imageUrl, alt: `${detail.title} product view`, label: "Product photo" }]}
            illustrative={detail.imageIsIllustrative}
          />
        </div>

        <section className="space-y-4">
          <BrakePadHeading detail={detail} />

          <BrakePadPurchase
            detail={detail}
            vehicleFitmentStatus={vehicleFitmentStatus}
            vehicleFitmentCondition={vehicleFitmentCondition}
            vehicleLabel={[vehicleLabel, vehicleDetail].filter(Boolean).join(" · ")}
            vehicle={vehicle}
          />
        </section>
      </section>);
}

function BrakePadSpecifications({detail}:{detail:BrakePadDetail}) {
  return (<section className="border-t border-black/10 bg-white">
        <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <div className="mb-4">
            <h2 className="text-2xl font-black sm:text-3xl">Product Specifications</h2>
          </div>

          <div className="divide-y divide-black/10 overflow-hidden rounded-lg border border-black/10 bg-white">
            <AccordionItem title="Dimensions and fitment" open>
              <p className="mb-5">{detail.packDescription}</p>
              <DimensionsTable detail={detail} />
              <FitmentTable fitments={detail.fitments} />
            </AccordionItem>

            <AccordionItem title="Installation & Bedding-in Notes">
              Brake pads are safety-critical parts and should be installed by a suitably qualified person. Inspect the discs, caliper slides and related hardware, follow the vehicle manufacturer&apos;s torque procedure, then complete the pad maker&apos;s bedding-in process before normal use.
            </AccordionItem>

            <AccordionItem title="Shipping">
              Orders are dispatched from Auckland. Final dispatch timing is confirmed with current stock availability.
            </AccordionItem>

            <AccordionItem title="Returns & Warranty">
              Compare the new pad shape and dimensions before installation. Contact NexAutoParts immediately if the supplied set does not match the confirmed vehicle application; installed or contaminated brake components may have restricted return eligibility.
            </AccordionItem>
          </div>
        </div>
      </section>);
}

function DimensionsTable({ detail }: { detail: BrakePadDetail }) {
  const dimensions: Array<[string,number|null|undefined]> = [
    ["Length", detail.lengthMm],
    ["Width", detail.widthMm],
    ["Thickness", detail.thicknessMm]
  ];

  return (
    <section aria-labelledby="brake-pad-dimensions">
      <h3 id="brake-pad-dimensions" className="mb-3 text-base font-black text-ink">Dimensions</h3>
      <div className="overflow-hidden rounded-lg border border-black/10">
        <table className="w-full table-fixed text-left text-xs sm:text-sm">
          <thead className="bg-ink text-white">
            <tr>{dimensions.map(([label]) => <th key={label} className="px-3 py-2.5 font-black">{label}</th>)}</tr>
          </thead>
          <tbody>
            <tr>{dimensions.map(([label, value]) => <td key={label} className="px-3 py-3 font-black text-ink">{formatBrakePadDimension(value ?? 0)} mm</td>)}</tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

function FitmentTable({ fitments }: { fitments: BrakePadFitment[] }) {
  return (
    <section className="mt-7" aria-labelledby="brake-pad-fitment-table">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <h3 id="brake-pad-fitment-table" className="text-base font-black text-ink">Vehicle fitment</h3>
        {fitments.length > 0 ? <p className="text-xs font-bold text-steel">{fitments.length} listed application{fitments.length === 1 ? "" : "s"}</p> : null}
      </div>
      <div className="max-h-[420px] overflow-auto rounded-lg border border-black/10">
        <table className="min-w-[660px] w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 bg-ink text-white">
            <tr>
              <th className="px-3 py-2.5 font-black">Make</th>
              <th className="px-3 py-2.5 font-black">Model</th>
              <th className="px-3 py-2.5 font-black">Chassis</th>
              <th className="px-3 py-2.5 font-black">Engine</th>
            </tr>
          </thead>
          <tbody>
            {fitments.map((fitment, index) => (
              <tr key={`${fitment.make}-${fitment.model}-${fitment.chassis}-${fitment.engine}-${index}`} className="border-t border-black/10 odd:bg-zinc-50">
                <td className="whitespace-nowrap px-3 py-2.5 font-black text-ink">{fitment.make}</td>
                <td className="px-3 py-2.5 font-bold text-ink">{fitment.model}</td>
                <td className="px-3 py-2.5 font-semibold text-steel">{fitment.chassis || "—"}</td>
                <td className="px-3 py-2.5 font-semibold text-steel">{fitment.engine || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function AccordionItem({ title, children, open = false }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details className="group p-5" open={open}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 font-black">
        {title}
        <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-steel transition-transform group-open:rotate-180"/>
      </summary>
      <div className="mt-4 text-sm font-bold leading-7 text-steel">{children}</div>
    </details>
  );
}
