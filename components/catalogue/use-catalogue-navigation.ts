'use client';

import { useCallback } from 'react';
import { catalogueFilterKey, type CatalogueRequest } from '@/src/domain/catalogue';
import type { VehicleContext } from '@/src/domain/vehicle';
import { catalogueHistoryState, catalogueNavigationHref, catalogueRequestFromLocation, cataloguePaginationHref } from '@/src/interface/catalogue';

export function useCatalogueNavigation(search: string, request: CatalogueRequest, vehicle: VehicleContext | null, pathname: string) {
  const filterKey = catalogueFilterKey(request, vehicle);
  const changePage = useCallback((page: number) => {
    const state = { key: filterKey, page };
    const href = cataloguePaginationHref(search, page, pathname);
    window.history.pushState(catalogueHistoryState(window.history.state, state, true), '', href);
  }, [filterKey, search, pathname]);
  function navigate(changes: Record<string, string | null>) {
    const href = catalogueNavigationHref(search, request.fit, changes, pathname);
    const nextRequest = catalogueRequestFromLocation(Object.fromEntries(new URL(href, window.location.origin).searchParams), 1, Boolean(vehicle));
    const state = { key: catalogueFilterKey(nextRequest, vehicle), page: 1 };
    window.history.pushState(catalogueHistoryState(window.history.state, state, true), '', href);
  }
  function changeCategory(category: string) {
    const changes: Record<string, string | null> = { category: category === 'all' ? null : category };
    for (const key of new URLSearchParams(search).keys()) if (key.startsWith('f.')) changes[key] = null;
    navigate(changes);
  }
  return { page: request.page, changePage, navigate, changeCategory };
}
