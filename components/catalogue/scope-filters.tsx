import { catalogueCategories } from '@/src/domain/catalogue';
import type { CatalogueBrowserState } from './use-catalogue-browser';

export function CatalogueScopeFilters({state}: {state: CatalogueBrowserState}) {
  return <div className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-bold">
    {state.vehicle ? <label className="inline-flex min-h-11 cursor-pointer items-center gap-2">
      <input type="checkbox" checked={state.request.fit} onChange={event => state.navigate({fit: event.target.checked ? 'vehicle' : null})}
        className="h-5 w-5 accent-signal"/>Confirmed fits only
    </label> : null}
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2">
      <input type="checkbox" checked={Boolean(state.request.dealsOnly)} onChange={event => state.navigate({deals: event.target.checked ? '1' : null})}
        className="h-5 w-5 accent-signal"/>Deals only
    </label>
  </div>;
}

export function CatalogueCategoryTabs({state}: {state: CatalogueBrowserState}) {
  return <nav aria-label="Catalogue categories" className="mb-2 flex gap-2 overflow-x-auto pb-2">
    {catalogueCategories.map(([id, name]) => <button key={id} type="button" onClick={() => state.changeCategory(id)}
      aria-pressed={id === state.request.category}
      className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border px-4 text-sm font-bold ${id === state.request.category ? 'border-ink bg-ink text-white' : 'border-black/15 bg-white text-ink hover:border-ink'}`}>
      {id === 'all' ? 'All parts' : name}<span>({state.page?.counts[id] ?? '…'})</span>
    </button>)}
  </nav>;
}

export function CatalogueFacets({state}: {state: CatalogueBrowserState}) {
  if (!state.page?.facets.length && !Object.keys(state.request.facets).length) return null;
  return <div className="mb-5 flex flex-wrap items-end gap-3">
    {state.page?.facets.map(facet => <label key={facet.key} className="text-xs font-bold text-steel">{facet.label}
      <select value={state.request.facets[facet.key] ?? ''} onChange={event => state.navigate({['f.' + facet.key]: event.target.value || null})}
        className="mt-1 block h-11 rounded-lg border border-black/15 bg-white px-3 text-sm text-ink">
        <option value="">All</option>{facet.values.map(value => <option key={value}>{value}</option>)}
      </select>
    </label>)}
    {Object.keys(state.request.facets).length ? <button type="button" className="min-h-11 text-sm font-bold underline"
      onClick={() => state.navigate(Object.fromEntries(Object.keys(state.request.facets).map(key => ['f.' + key, null])))}>Clear product filters</button> : null}
  </div>;
}
