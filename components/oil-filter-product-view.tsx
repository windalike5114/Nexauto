import {ChevronDown} from "lucide-react";
import { ProductVehicleFitment } from '@/components/product-vehicle-fitment';
import { OilFilterProductGallery } from "@/components/oil-filter-product-gallery";
import { OilFilterPurchase } from "@/components/oil-filter-purchase";
import {CampaignProductPrice,CampaignBadge} from '@/components/campaign';
import type { OilFilterDetail } from "@/lib/oil-filter";
import type { ProductVehicleView } from '@/src/interface/product-detail';
import { productStructuredData } from '@/src/interface/seo';
import { SeoStructuredData } from './seo-structured-data';
import {productCrossReferences} from '@/src/domain/catalogue';
import {ProductCrossReferences} from './product-cross-references';
import { MarketingEventTracker } from './marketing';
import { marketingProduct } from '@/src/domain/marketing';
import { catalogueDisplayTitle } from '@/src/interface/catalogue';

type ProductViewProps = { detail: OilFilterDetail; context: ProductVehicleView };

export function OilFilterProductView({ detail,context }: ProductViewProps) {
  return <main>
    <MarketingEventTracker event={marketingProduct(detail.partNumber,detail.variant.price)}/>
    <OilFilterStructuredData detail={detail} />
    <OilFilterOverview detail={detail} context={context} />
    <OilFilterSpecifications detail={detail} />
  </main>;
}

function OilFilterStructuredData({detail}:{detail:OilFilterDetail}) {
  const jsonLd = productStructuredData({
    name: detail.title,
    sku: detail.partNumber,
    category: "Oil Filters",
    path: `/oil-filters/${encodeURIComponent(detail.partNumber)}`,
    images: [detail.imageUrl],
    description: `${detail.title}. Mostly for ${detail.mostlyFor}.`,
    price: detail.variant.price,
    
    purchasable: detail.commercial.purchasable,
    inventoryQuantity: detail.commercial.inventoryQuantity,
  });
  return <SeoStructuredData data={jsonLd} />;
}

function OilFilterHeading({detail}:{detail:OilFilterDetail}) {
  const titleParts=catalogueDisplayTitle(detail.title,'filters');
  return (<header>
            
            <h1 className="text-2xl font-black leading-tight text-ink sm:text-4xl">
              {titleParts.title}
            </h1>
            {titleParts.subtitle ? (
              <p className="mt-2 text-sm font-normal leading-6 text-steel sm:text-base">{titleParts.subtitle}</p>
            ) : null}
            <div className="mt-3 space-y-0.5 text-sm font-bold text-steel">
              <p>SKU: {detail.partNumber}</p>
              <ProductCrossReferences values={productCrossReferences(detail.partNumber,[detail.supplierRef])}/>
            </div>
            <div className="mt-4">
              <CampaignProductPrice product={{...detail.variant,category:'filter'}}/>
            </div>
          </header>);
}

function OilFilterOverview({detail,context}:ProductViewProps) {
  const {vehicle,vehicleFitmentStatus,vehicleFitmentCondition}=context;
  return (<section className="mx-auto grid max-w-7xl gap-5 px-4 py-5 sm:px-6 sm:py-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-8 lg:px-8">
        <div className="relative space-y-4 lg:sticky lg:top-28 lg:self-start"><CampaignBadge product={{category:'filter'}}/>
          <OilFilterProductGallery
            items={[{ src: detail.imageUrl, alt: `${detail.title} product view`, label: "Product photo" }]}
            illustrative={false}
          />
        </div>

        <section className="space-y-4">
          <OilFilterHeading detail={detail} />

          <ProductVehicleFitment checkedVehicle={vehicle} status={vehicleFitmentStatus} condition={vehicleFitmentCondition}/>

          <OilFilterPurchase detail={detail} vehicle={vehicle} vehicleFitmentStatus={vehicleFitmentStatus} vehicleFitmentCondition={vehicleFitmentCondition} />
        </section>
      </section>);
}

function OilFilterSpecifications({detail}:{detail:OilFilterDetail}) {
  return (<section className="border-t border-black/10 bg-white">
        <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <div className="mb-4">
            <h2 className="text-2xl font-black sm:text-3xl">Product Specifications</h2>
          </div>

          <div className="divide-y divide-black/10 overflow-hidden rounded-lg border border-black/10 bg-white">
            <AccordionItem title="Dimensions and fitment" open>
              <dl className="overflow-hidden rounded-lg border border-black/10">
                {detail.specifications.map((spec) => (
                  <div key={spec.label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-4 border-b border-black/10 px-4 py-3 last:border-b-0 odd:bg-zinc-50">
                    <dt className="font-black text-ink">{spec.label}</dt>
                    <dd className="break-words text-right text-steel">{spec.value}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-6">
                <h3 className="font-black text-ink">Model fitment</h3>
                <p className="mt-2">{detail.mostlyFor}</p>
              </div>
            </AccordionItem>

            <AccordionItem title="Installation Notes">
              Compare the replacement filter and supplied seals with the removed part before installation. Follow the vehicle manufacturer&apos;s tightening procedure and check for leaks after start-up.
            </AccordionItem>
            <AccordionItem title="Shipping">
              Orders are dispatched from Auckland. Final dispatch timing is confirmed with current stock availability.
            </AccordionItem>
            <AccordionItem title="Returns & Warranty">
              Contact NexAutoParts before installation if the filter does not match the removed part. Installed or oil-contaminated items may have restricted return eligibility.
            </AccordionItem>
          </div>
        </div>
      </section>);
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
