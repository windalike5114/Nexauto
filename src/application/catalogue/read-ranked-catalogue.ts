import type { CatalogueEntry, CatalogueRankingRepository, CatalogueReadError } from '../../domain/catalogue';
import type { Result } from '../../domain/result';

export function makeReadRankedCatalogue(repository: CatalogueRankingRepository) {
  return async (): Promise<Result<CatalogueEntry[], CatalogueReadError>> => {
    try {
      const [entries, popularity] = await Promise.allSettled([repository.entries(), repository.popularity()]);
      if (entries.status === 'rejected') return { ok: false, error: { code: 'CATALOGUE_UNAVAILABLE' } };
      const demand = new Map((popularity.status === 'fulfilled' ? popularity.value : []).map(row => [row.sku, row]));
      return { ok: true, value: entries.value.map(entry => ({ ...entry, popularity: demand.get(entry.sku) })) };
    } catch {
      return { ok: false, error: { code: 'CATALOGUE_UNAVAILABLE' } };
    }
  };
}
