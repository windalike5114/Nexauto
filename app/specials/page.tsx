import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { campaignState } from '@/src/domain/campaign';
import { christmasPageMetadata, publicPageMetadata } from '@/src/interface/seo';
import { ChristmasSpecials } from './christmas';
import { VehiclePartsLanding } from '../shop/vehicle-parts-landing';
import type { StorefrontParams } from '../shop/catalogue-page';
import { SpecialsOffers } from './offers';

export const dynamic = 'force-dynamic';
const regularMetadata: Metadata = publicPageMetadata({
  title: 'Weekly Deals', description: 'Current NexAutoParts weekly offers and value bundles.', path: '/specials',
});

export function generateMetadata(): Metadata {
  return campaignState().id === 'christmas-2026' ? christmasPageMetadata('/specials') : regularMetadata;
}

export default function SpecialsPage({searchParams}: {searchParams: Promise<StorefrontParams>}) {
  if (campaignState().id === 'christmas-2026') return <ChristmasSpecials searchParams={searchParams}/>;
  return <main className="bg-slate-50">
    <section className="bg-ink text-white">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-black sm:text-4xl">Weekly Deals</h1>
        <Link href="#vehicle-parts" prefetch={false} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-white px-4 text-sm font-bold text-ink">
          Find parts for my vehicle <ArrowRight className="h-4 w-4" aria-hidden/>
        </Link>
      </div>
    </section>
    <Suspense fallback={<div className="min-h-64 animate-pulse bg-zinc-50" aria-label="Loading parts"/>}>
      <VehiclePartsLanding searchParams={searchParams} discovery={<SpecialsOffers/>}/>
    </Suspense>
  </main>;
}
