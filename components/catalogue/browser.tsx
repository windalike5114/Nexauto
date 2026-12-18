'use client';

import { useRef } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { cataloguePageSize } from '@/src/domain/catalogue';
import type { CataloguePage } from '@/src/interface/catalogue';
import { VehiclePartsFinder } from '../vehicle-parts-finder';
import { CatalogueFilters, CatalogueSearch } from './filters';
import { CataloguePagination } from './pagination';
import { CatalogueRecommendations, CatalogueResults } from './results';
import { useCatalogueBrowser, type CatalogueBrowserState } from './use-catalogue-browser';
import {CatalogueFitmentMeasurement} from '@/components/marketing';
import { CatalogueScopeFilters } from './scope-filters';

export function CatalogueBrowser({ initialPage }: { initialPage: CataloguePage }) {
  const state = useCatalogueBrowser(initialPage);
  return <main className="min-h-screen bg-[#F8FAFC] text-ink">
    <CatalogueFitmentMeasurement page={state.isLoading ? null : state.page} vehicle={state.vehicle} category={state.request.category}/>
    <CatalogueHeading state={state}/>
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <CatalogueVehicleFilter state={state}/>
      <CatalogueError state={state}/>
      <div className="grid gap-6 lg:grid-cols-[210px_minmax(0,1fr)]">
        <aside className="hidden rounded-xl border border-black/10 bg-white p-4 shadow-sm lg:block lg:self-start"><CatalogueFilters state={state}/></aside>
        <CatalogueResultSection state={state}/>
      </div>
    </div>
  </main>;
}

function CatalogueHeading({ state }: { state: CatalogueBrowserState }) {
  const { category, fit } = state.request;
  return <section className="bg-ink text-white">
    <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 sm:py-8 lg:px-8">
      <h1 className="text-3xl font-black sm:text-4xl">{category === 'all' ? (fit ? 'Parts for your vehicle' : 'Shop all parts') : state.label}</h1>
    </div>
  </section>;
}

function CatalogueVehicleFilter({ state }: { state: CatalogueBrowserState }) {
  return <section aria-label="Catalogue vehicle filter">
    {!state.vehicle ? <div className="mb-6"><VehiclePartsFinder category={state.request.category}/></div> : null}
    <CatalogueScopeFilters state={state}/>
  </section>;
}

export function CatalogueError({state}: {state: CatalogueBrowserState}) {
  return state.error ? <div role="alert" className="mb-5 rounded-lg border border-amber-700/20 bg-amber-50 p-4 text-sm font-bold text-amber-950">
    {state.error}<button type="button" disabled={!state.canRetry} onClick={state.retry} className="ml-3 underline disabled:opacity-50">
      {state.canRetry ? 'Try again' : 'Please wait before retrying'}
    </button>
  </div> : null;
}

export function CatalogueResultSection({ state, isLanding = false }: { state: CatalogueBrowserState; isLanding?: boolean }) {
  const results = useRef<HTMLElement>(null), status = useRef<HTMLParagraphElement>(null);
  function changePage(value: number) {
    const page = Math.min(state.totalPages, Math.max(1, value));
    if (page === state.currentPage || state.isLoading) return;
    state.changePage(page);
    window.requestAnimationFrame(() => {
      status.current?.focus({ preventScroll: true });
      results.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
  }
  const pagination = { page: state.currentPage, totalPages: state.totalPages, onChange: changePage, hrefForPage: state.pageHref };
  return <section ref={results} aria-label="Product results" aria-busy={state.isLoading} className="min-w-0 scroll-mt-44">
    {!isLanding ? <details className="mb-4 rounded-xl border border-black/10 bg-white p-4 lg:hidden">
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-black"><SlidersHorizontal className="h-4 w-4"/>Filters</summary>
      <div className="mt-5"><CatalogueFilters state={state}/></div>
    </details> : null}
    <CatalogueSearch state={state}/>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <p ref={status} tabIndex={-1} className="text-xs font-bold text-steel outline-none sm:text-sm" role="status">{catalogueStatus(state)}</p>
      <CataloguePagination label="Product pagination" {...pagination}/>
    </div>
    <CatalogueResults state={state} isLanding={isLanding}/>
    {state.totalPages > 1 ? <div className="mt-6 flex justify-center"><CataloguePagination label="Product pagination bottom" {...pagination}/></div> : null}
    <CatalogueRecommendations state={state}/>
  </section>;
}

function catalogueStatus(state: CatalogueBrowserState) {
  if (state.isLoading) return 'Loading products…';
  const label = state.request.fit ? (state.total === 1 ? 'confirmed match' : 'confirmed matches') : (state.total === 1 ? 'product' : 'products');
  const range = state.total > cataloguePageSize ? ` · ${(state.currentPage - 1) * cataloguePageSize + 1}–${Math.min(state.currentPage * cataloguePageSize, state.total)}` : '';
  return `${state.total} ${label}${range}`;
}
