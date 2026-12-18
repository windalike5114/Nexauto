import {availableHighlightsFirst, highlightWiperIds, type StorefrontHighlightRepository, type StorefrontHighlights} from '../../domain/storefront-highlights';
import type {Result} from '../../domain/result';

export function makeReadStorefrontHighlights(repository: StorefrontHighlightRepository) {
  return async (campaign: boolean): Promise<Result<StorefrontHighlights, 'HIGHLIGHTS_UNAVAILABLE'>> => {
    try {
      const index = await repository.index();
      const ids = highlightWiperIds(index, campaign);
      const [wiperSets, filters, brakes, bulbs] = await Promise.all([
        repository.wipers(ids),
        repository.filters(index.filters.slice(0, 8)),
        repository.brakes(index.brakes.slice(0, 8)),
        repository.bulbs(),
      ]);
      const ordered = availableHighlightsFirst(ids.flatMap(id => wiperSets.filter(row => row.id === id)));
      return {ok: true, value: {wiperSets: ordered.slice(0, campaign ? 8 : 6), products: [...availableHighlightsFirst(bulbs), ...filters, ...brakes]}};
    } catch {
      return {ok: false, error: 'HIGHLIGHTS_UNAVAILABLE'};
    }
  };
}
