'use client';

import { useEffect, useState } from 'react';
import { catalogueFilterKey, type CatalogueRequest } from '@/src/domain/catalogue';
import type { VehicleContext } from '@/src/domain/vehicle';
import { requestCataloguePage, type CataloguePage } from '@/src/interface/catalogue';

type Failure = { key: string; message: string; retryAt: number };
type Loaded = { key: string; revision: number; data: CataloguePage };
type ReadOptions = {
  request: CatalogueRequest; vehicle: VehicleContext | null; requestKey: string; revision: number;
  onLoaded: (value: Loaded) => void; onFailure: (value: Failure) => void;
  onPage: (page: number) => void;
};

function startCatalogueRead(options: ReadOptions) {
  const { request, vehicle, requestKey, revision, onLoaded, onFailure, onPage } = options;
  const controller = new AbortController();
  let isActive = true;
  onFailure({ key: '', message: '', retryAt: 0 });
  void requestCataloguePage(request, vehicle, controller.signal).then(result => {
    if (!isActive) return;
    if (!result.ok) {
      onFailure({ key: requestKey + ':' + revision, message: result.error.message,
        retryAt: Date.now() + result.error.retryAfterSeconds * 1000 });
      return;
    }
    onLoaded({ key: catalogueFilterKey(request, vehicle) + ':' + result.value.page, revision, data: result.value });
    if (result.value.page !== request.page) onPage(result.value.page);
  });
  return () => { isActive = false; controller.abort(); };
}

export function useCatalogueData(request: CatalogueRequest, vehicle: VehicleContext | null, initialPage: CataloguePage, onPage: (page: number) => void) {
  const requestKey = catalogueFilterKey(request, vehicle) + ':' + request.page;
  const [revision, setRevision] = useState(0);
  const [loaded, setLoaded] = useState<Loaded>({ key: initialPage.filterKey + ':' + initialPage.page, revision: 0, data: initialPage });
  const [failure, setFailure] = useState<Failure>({ key: '', message: '', retryAt: 0 });
  useEffect(() => {
    if (loaded.key === requestKey && loaded.revision === revision) return;
    return startCatalogueRead({ request, vehicle, requestKey, revision, onLoaded: setLoaded, onFailure: setFailure, onPage });
  }, [request, vehicle, requestKey, revision, loaded.key, loaded.revision, onPage]);
  useEffect(() => {
    if (!failure.retryAt) return;
    const timer = window.setTimeout(() => setFailure(previous => ({ ...previous, retryAt: 0 })), Math.max(0, failure.retryAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [failure.retryAt]);
  const page = loaded.key === requestKey && loaded.revision === revision ? loaded.data : null;
  const hasFailure = failure.key === requestKey + ':' + revision;
  return { page, isLoading: !page && !hasFailure, error: hasFailure ? failure.message : page?.error ?? '',
    canRetry: !hasFailure || failure.retryAt <= Date.now(), retry: () => setRevision(value => value + 1), reset: () => setRevision(0) };
}
