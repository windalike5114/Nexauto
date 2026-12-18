import Image from 'next/image';
import Link from 'next/link';
import { ProductConfigurator } from './product-configurator';
import { VehiclePartsFinder } from './vehicle-parts-finder';
import {formatMoney} from '@/src/interface/format';
import { productDetailContent, productImage } from '@/src/interface/product-content';
import type { Product, ProductAttributes, ProductVariant } from '@/src/domain/storefront';
import { MarketingEventTracker } from './marketing';
import { marketingProduct } from '@/src/domain/marketing';
type ProductDetailProps = {
    product: Product;
    attributes: ProductAttributes;
    variants: ProductVariant[];
};
export function ProductDetailContent(props: ProductDetailProps) {
    return <main>
    <MarketingEventTracker event={marketingProduct(props.variants[0]?.sku??props.product.slug,props.product.price)}/>
    <section className="mx-auto grid max-w-7xl gap-6 px-4 py-5 sm:px-6 sm:py-6 lg:grid-cols-[0.95fr_1.05fr] lg:px-8">
      <ProductImagePanel product={props.product}/>
      <ProductPurchasePanel {...props}/>
    </section>
    <ProductSpecifications product={props.product}/>
  </main>;
}
function ProductImagePanel({ product }: {
    product: Product;
}) {
    const image = productImage(product);
    return <div className="lg:sticky lg:top-28 lg:self-start">
    <div className="relative aspect-[4/3] overflow-hidden rounded-lg border border-black/10 bg-white lg:aspect-auto lg:h-[400px]">
      {image ? <Image src={image} alt={product.name} fill priority className={product.category === 'wiper' || product.category === 'bulb' ? 'object-contain p-6' : 'object-cover'} sizes="(min-width: 1024px) 50vw, 100vw"/> : <div className="grid h-full place-items-center font-black text-steel">No image</div>}
    </div>
  </div>;
}
function ProductHeading({ product, hasFitmentEnquiry }: {
    product: Product;
    hasFitmentEnquiry: boolean;
}) {
    return <div>
    <h1 className="text-2xl font-black leading-tight sm:text-4xl">{product.name}</h1>
    {!product.purchasable||hasFitmentEnquiry?<p className="mt-4 text-3xl font-black">{product.inventoryQuantity===0 ? formatMoney(product.price) : !product.purchasable ? 'Coming soon' : hasFitmentEnquiry ? 'Fitment enquiry' : formatMoney(product.price)}</p>:null}
  </div>;
}
function ProductSupportNotice({ product, hasFitmentEnquiry }: {
    product: Product;
    hasFitmentEnquiry: boolean;
}) {
    if (product.purchasable && !hasFitmentEnquiry)
        return null;
    const isUnavailable = !product.purchasable;
    return <section className={isUnavailable ? 'rounded-lg border border-amber-300 bg-amber-50 p-5' : 'rounded-lg border border-signal/20 bg-[#F8FAFC] p-5'}>
    <p className="text-sm font-black text-ink">{product.inventoryQuantity===0 ? 'Out of stock' : isUnavailable ? 'Currently unavailable' : 'Vehicle-specific fitment requires confirmation.'}</p>
    <Link href={`/contact?part=${encodeURIComponent(product.name)}`} className="mt-4 inline-flex h-11 items-center justify-center rounded bg-ink px-4 text-sm font-black text-white transition hover:-translate-y-0.5 hover:bg-black">
      {isUnavailable ? 'Ask about this product' : 'Contact Us'}
    </Link>
  </section>;
}
function ProductPurchasePanel({ product, attributes, variants }: ProductDetailProps) {
    const hasFitmentEnquiry = product.slug === 'vehicle-fit-battery' || product.slug === 'vehicle-fit-oil-filter';
    return <section className="space-y-4">
    <ProductHeading product={product} hasFitmentEnquiry={hasFitmentEnquiry}/>
    <ProductSupportNotice product={product} hasFitmentEnquiry={hasFitmentEnquiry}/>
    {product.purchasable && !hasFitmentEnquiry ? <ProductConfigurator product={product} attributes={attributes} variants={variants}/> : null}
  </section>;
}
function ProductSpecifications({ product }: {
    product: Product;
}) {
    const content = productDetailContent(product);
    return <section className="border-t border-black/10 bg-white">
    <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 sm:py-8 lg:grid-cols-[0.85fr_1.15fr] lg:px-8">
      <div>
        <h2 className="mt-1 text-2xl font-black sm:text-3xl">Product Specifications</h2>
        <p className="mt-3 leading-7 text-steel">{content.intro}</p>
        <div className="mt-4 flex flex-wrap gap-2">{content.highlights.map(item => <span key={item} className="rounded bg-zinc-100 px-3 py-2 text-sm font-bold text-steel">{item}</span>)}</div>
        {product.category === 'wiper' ? <div className="mt-4"><VehiclePartsFinder compact category="wipers"/></div> : null}
      </div>
      <div className="grid gap-4 md:grid-cols-2">{content.sections.map(section => <article key={section.title} className="rounded-lg border border-black/10 bg-zinc-50 p-5">
        <h3 className="text-lg font-black">{section.title}</h3><p className="mt-3 leading-7 text-steel">{section.body}</p>
      </article>)}</div>
    </div>
  </section>;
}
