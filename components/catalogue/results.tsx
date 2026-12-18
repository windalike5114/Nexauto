import Link from 'next/link';
import { CatalogueProductCard } from './product-card';
import type { CatalogueBrowserState } from './use-catalogue-browser';

export function CatalogueResults({ state, isLanding = false }: { state: CatalogueBrowserState; isLanding?: boolean }) {
  const grid = isLanding ? 'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5' : 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4';
  if (state.isLoading) return <div className={grid} aria-label="Loading products">
    {Array.from({ length: 24 }, (_, index) => <div key={index} className="h-64 animate-pulse rounded-lg bg-zinc-200"/>)}
  </div>;
  const items = state.page?.items ?? [];
  const reserveFitmentSpace=items.some(entry=>entry.status==='fits'||entry.status==='conditional');
  const reserveStockSpace=items.some(entry=>entry.outOfStock);
  if (items.length) return <div className={grid}>
    {items.map(entry => <CatalogueProductCard key={entry.id} entry={entry} isLanding={isLanding} reserveFitmentSpace={reserveFitmentSpace} reserveStockSpace={reserveStockSpace}/>)}
  </div>;
  return <CatalogueEmpty state={state}/>;
}

function CatalogueEmpty({ state }: { state: CatalogueBrowserState }) {
  const { request, navigate } = state;
  return <div className="rounded-xl border border-black/10 bg-white p-7 shadow-sm">
    <h2 className="text-xl font-black">{request.dealsOnly ? 'No deals in this selection' : request.fit ? 'No confirmed matches in this selection' : 'No products found'}</h2>
    <div className="mt-5 flex flex-wrap gap-3">
      <button onClick={() => navigate(request.dealsOnly ? {deals: null} : {fit: null})} className="rounded-lg bg-ink px-4 py-3 text-sm font-black text-white">{request.dealsOnly ? 'Show all prices' : 'Browse this category'}</button>
      {request.query || Object.keys(request.facets).length ? <button
        onClick={() => navigate({ q: null, ...Object.fromEntries(Object.keys(request.facets).map(key => ['f.' + key, null])) })}
        className="rounded-lg border border-black/15 px-4 py-3 text-sm font-black">Clear filters</button> : null}
      <Link href="/contact" className="px-3 py-3 text-sm font-black text-signal">Find a part</Link>
    </div>
  </div>;
}

export function CatalogueRecommendations({ state }: { state: CatalogueBrowserState }) {
  if (!state.recommendations.length) return null;
  return <section className="mt-8 border-t border-black/10 pt-6">
    <h2 className="text-xl font-black">More for your vehicle</h2>
    <div className="mt-4 flex flex-wrap gap-3">
      {state.recommendations.map(([id, name]) => <button key={id} onClick={() => state.changeCategory(id)}
        className="rounded-lg border border-black/15 bg-white px-4 py-3 text-sm font-black">
        {name} <span className="ml-2 text-steel">{state.page?.counts[id]}</span>
      </button>)}
    </div>
  </section>;
}
