import { Search } from 'lucide-react';
import { catalogueCategories } from '@/src/domain/catalogue';
import type { CatalogueBrowserState } from './use-catalogue-browser';
import { CatalogueFacets } from './scope-filters';

export function CatalogueFilters({ state }: { state: CatalogueBrowserState }) {
  const { request, page, changeCategory } = state;
  return <div className="space-y-5">
    <nav aria-label="Catalogue categories" className="space-y-1">
      <h2 className="mb-3 text-sm font-black">Categories</h2>
      {catalogueCategories.map(([id, name]) => <button key={id} onClick={() => changeCategory(id)} aria-current={id === request.category ? 'page' : undefined}
        className={`flex min-h-10 w-full items-center justify-between rounded-lg px-3 text-left text-sm font-bold ${id === request.category ? 'bg-signal/5 text-signal' : 'text-steel hover:bg-black/5'}`}>
        <span>{name}</span><span className="ml-2 text-xs">{page?.counts[id] ?? '…'}</span>
      </button>)}
    </nav>
    <CatalogueFacets state={state}/>
  </div>;
}

export function CatalogueSearch({ state }: { state: CatalogueBrowserState }) {
  const { query, sort } = state.request;
  return <form onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    state.navigate({ q: String(data.get('q') || '') || null, sort: String(data.get('sort') || 'featured') });
  }} key={`${query}-${sort}`} className="mb-5 flex flex-wrap gap-2 rounded-xl border border-black/10 bg-white p-3 shadow-sm">
    <div className="flex w-full min-w-0 items-center rounded-lg border border-black/15 sm:w-auto sm:flex-1">
      <Search className="ml-3 h-4 w-4 shrink-0 text-steel"/>
      <input type="search" name="q" aria-label="Search this catalogue" defaultValue={query} placeholder="Part name, specification or SKU"
        className="h-11 min-w-0 flex-1 rounded-lg px-3 text-sm font-semibold outline-none"/>
    </div>
    <select name="sort" aria-label="Sort products" defaultValue={sort} className="h-11 max-w-full rounded-lg border border-black/15 bg-white px-2 text-xs font-bold">
      <option value="featured">Featured</option><option value="price-asc">Price: Low to high</option>
      <option value="price-desc">Price: High to low</option><option value="name-asc">Name: A–Z</option>
    </select>
    <button className="h-11 rounded-lg bg-ink px-4 text-xs font-black text-white">Apply</button>
  </form>;
}
