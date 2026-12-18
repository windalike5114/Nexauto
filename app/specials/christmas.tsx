import { Suspense } from 'react';
import { ChristmasHero, ChristmasTerms } from '@/components/campaign';
import { VehiclePartsLanding } from '../shop/vehicle-parts-landing';
import type { StorefrontParams } from '../shop/catalogue-page';
import { SpecialsOffers } from './offers';

export function ChristmasSpecials({searchParams}: {searchParams: Promise<StorefrontParams>}) {
  return <main className="bg-white">
    <ChristmasHero/>
    <Suspense fallback={<div className="mx-auto min-h-64 max-w-7xl animate-pulse bg-zinc-50" aria-label="Loading parts"/>}>
      <VehiclePartsLanding searchParams={searchParams} discovery={<SpecialsOffers/>}/>
    </Suspense>
    <ChristmasTerms/>
  </main>;
}
