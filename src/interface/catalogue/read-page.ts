import type { CatalogueRead, CatalogueReadError, CatalogueRequest } from '../../domain/catalogue';
import type { Result } from '../../domain/result';
import { buildCataloguePage } from './serialize';
import type { CataloguePage } from './types';

export function makeCataloguePageReader(read: () => Promise<Result<CatalogueRead, CatalogueReadError>>) {
  return async (request: CatalogueRequest): Promise<Result<CataloguePage, CatalogueReadError>> => {
    const result = await read();
    if (!result.ok) return result;
    const { entries, vehicle, isFitmentUnavailable } = result.value;
    const message = isFitmentUnavailable ? 'Vehicle fitment could not be checked. Please try again.' : '';
    return { ok: true, value: buildCataloguePage(entries, { ...request, fit: Boolean(request.fit && vehicle) }, vehicle, message) };
  };
}
