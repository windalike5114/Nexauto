'use client';

import { useMemo } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { catalogueCategories, cataloguePageSize } from '@/src/domain/catalogue';
import { catalogueRequestFromLocation, cataloguePaginationHref, type CataloguePage } from '@/src/interface/catalogue';
import { useVehicleContext } from '../vehicle-context';
import { useCatalogueData } from './use-catalogue-data';
import { useCatalogueNavigation } from './use-catalogue-navigation';

export function useCatalogueBrowser(initialPage: CataloguePage) {
  const { vehicle } = useVehicleContext();
  const search = useSearchParams().toString();
  const pathname = usePathname();
  const hasVehicle = Boolean(vehicle);
  const baseRequest = useMemo(() => catalogueRequestFromLocation(Object.fromEntries(new URLSearchParams(search)), undefined, hasVehicle), [search, hasVehicle]);
  const navigation = useCatalogueNavigation(search, baseRequest, vehicle, pathname);
  const request = useMemo(() => ({ ...baseRequest, page: navigation.page }), [baseRequest, navigation.page]);
  const data = useCatalogueData(request, vehicle, initialPage, navigation.changePage);
  const total = data.page?.total ?? 0;
  function navigate(changes: Record<string, string | null>) { data.reset(); navigation.navigate(changes); }
  function changeCategory(category: string) { data.reset(); navigation.changeCategory(category); }
  return { ...data, request, vehicle, navigate, changeCategory, changePage: navigation.changePage, pageHref: (page: number) => cataloguePaginationHref(search, page, pathname),
    currentPage: data.page?.page ?? request.page, total, totalPages: Math.max(1, Math.ceil(total / cataloguePageSize)),
    label: catalogueCategories.find(([id]) => id === request.category)?.[1] ?? 'All parts',
    recommendations: request.fit && request.category !== 'all'
      ? catalogueCategories.filter(([id]) => id !== 'all' && id !== request.category && (data.page?.counts[id] ?? 0) > 0).slice(0, 3) : [] };
}

export type CatalogueBrowserState = ReturnType<typeof useCatalogueBrowser>;
