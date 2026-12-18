'use client';

import type { CataloguePage } from '@/src/interface/catalogue';
import type { ReactNode } from 'react';
import { LandingVehicleSelectionBar } from '../vehicle-selection-bar';
import { useVehicleContext } from '../vehicle-context';
import { LandingFinder } from './landing-finder';
import { CatalogueResultSection, CatalogueError } from './browser';
import { CatalogueCategoryTabs, CatalogueScopeFilters, CatalogueFacets } from './scope-filters';
import { useCatalogueBrowser } from './use-catalogue-browser';
import { CatalogueFitmentMeasurement } from '../marketing';
import { useHydrated } from '../use-hydrated';

export function LandingCatalogue({initialPage,discovery}: {initialPage: CataloguePage;discovery?: ReactNode}) {
  const {vehicle, ready} = useVehicleContext();
  const hydrated = useHydrated();
  return <section id="vehicle-parts" className="scroll-mt-40 bg-slate-50 text-ink" aria-label="Find parts for your vehicle">
    {hydrated ? <LandingVehicleSelectionBar/> : null}
    {!hydrated || !ready ? <div className="mx-auto h-64 max-w-7xl animate-pulse bg-zinc-100" aria-label="Loading vehicle"/>
      : vehicle ? <LandingResults initialPage={initialPage}/> : <LandingFinder>{discovery}</LandingFinder>}
  </section>;
}

function LandingResults({initialPage}: {initialPage: CataloguePage}) {
  const state = useCatalogueBrowser(initialPage);
  return <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
    <CatalogueFitmentMeasurement page={state.isLoading ? null : state.page} vehicle={state.vehicle} category={state.request.category}/>
    <h2 className="mb-5 text-2xl font-black sm:text-3xl">Parts for your vehicle</h2>
    <CatalogueCategoryTabs state={state}/>
    <CatalogueScopeFilters state={state}/>
    <CatalogueFacets state={state}/>
    <CatalogueError state={state}/>
    <CatalogueResultSection state={state} isLanding/>
  </div>;
}
