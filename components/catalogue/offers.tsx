import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { PublicCatalogueEntry } from '@/src/interface/catalogue';
import { CatalogueProductCard } from './product-card';

export function CatalogueOffers({title,entries}: {title: string;entries: PublicCatalogueEntry[]}) {
  if (!entries.length) return null;
  return <section aria-labelledby="current-offers-heading">
    <div className="mb-4 flex items-center justify-between gap-4">
      <h2 id="current-offers-heading" className="text-2xl font-black">{title}</h2>
      <Link href="/shop?deals=1" prefetch={false} className="inline-flex min-h-11 items-center gap-1 text-sm font-bold underline">
        Shop all deals <ArrowRight className="h-4 w-4" aria-hidden/>
      </Link>
    </div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {entries.map(entry => <CatalogueProductCard key={entry.id} entry={entry}/>)}
    </div>
  </section>;
}
