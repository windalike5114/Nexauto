import {campaignPrice} from '../../domain/campaign';
import type { CatalogueRead, CatalogueReadError, CatalogueRepository } from '../../domain/catalogue';
import type { Result } from '../../domain/result';

export function makeReadCatalogue(repository: CatalogueRepository) {
  return async (): Promise<Result<CatalogueRead, CatalogueReadError>> => {
    try {
      const vehicle = await repository.vehicle();
      const entries = (await repository.entries()).map(entry => ({...entry, ...campaignPrice(entry)}));
      if (!vehicle) return { ok: true, value: { entries, vehicle, isFitmentUnavailable: false } };
      try {
        return { ok: true, value: { entries: await repository.match(entries, vehicle), vehicle, isFitmentUnavailable: false } };
      } catch {
        const unverified = entries.map(entry => ({ ...entry, status: undefined, condition: undefined, fitmentPositions: undefined }));
        return { ok: true, value: { entries: unverified, vehicle, isFitmentUnavailable: true } };
      }
    } catch {
      return { ok: false, error: { code: 'CATALOGUE_UNAVAILABLE' } };
    }
  };
}
