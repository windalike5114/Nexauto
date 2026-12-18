import { z } from 'zod';
import { catalogueFilterKey, catalogueVehicleKey, type CatalogueRequest } from '../../domain/catalogue';
import type { VehicleContext } from '../../domain/vehicle';
import type { Result } from '../../domain/result';
import { cataloguePageResponse } from './schemas';
import type { CataloguePage } from './types';

export type CatalogueClientError = { message: string; retryAfterSeconds: number };
type Fetcher = typeof fetch;
const failureBody = z.object({ error: z.string().min(1).max(500) });

function retryDelay(response: Response) {
  if (response.status !== 429 && response.status !== 503) return 0;
  const seconds = Number(response.headers.get('retry-after'));
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 3600) : 10;
}

async function readCatalogueResponse(response: Response, request: CatalogueRequest, vehicle: VehicleContext | null): Promise<Result<CataloguePage, CatalogueClientError>> {
  let body: unknown;
  try { body = await response.json(); }
  catch { return { ok: false, error: { message: 'Could not load products.', retryAfterSeconds: retryDelay(response) } }; }
  if (!response.ok) {
    const parsed = failureBody.safeParse(body);
    return { ok: false, error: {
      message: parsed.success ? parsed.data.error : 'Could not load products.',
      retryAfterSeconds: retryDelay(response),
    } };
  }
  const parsed = cataloguePageResponse.safeParse(body);
  if (!parsed.success || parsed.data.selectionKey !== catalogueVehicleKey(vehicle) || parsed.data.filterKey !== catalogueFilterKey(request, vehicle)) {
    return { ok: false, error: { message: 'Your selection has changed. Please try again.', retryAfterSeconds: 0 } };
  }
  return { ok: true, value: parsed.data };
}

export async function requestCataloguePage(request: CatalogueRequest, vehicle: VehicleContext | null, signal: AbortSignal, fetcher: Fetcher = fetch): Promise<Result<CataloguePage, CatalogueClientError>> {
  const identity = new URLSearchParams();
  if (vehicle) {
    identity.set('makeId', vehicle.makeId);
    identity.set('modelId', vehicle.modelId);
  }
  try {
    const response = await fetcher('/api/catalogue/page' + (identity.size ? '?' + identity : ''), {
      method: 'POST', credentials: 'same-origin', cache: 'no-store', signal,
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request),
    });
    return await readCatalogueResponse(response, request, vehicle);
  } catch {
    return { ok: false, error: { message: 'Could not load products. Please try again.', retryAfterSeconds: 0 } };
  }
}
