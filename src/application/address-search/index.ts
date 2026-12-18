import type {AddressCandidate, AddressSearchRepository, AddressSuggestion, AddressSearchError} from '../../domain/address-search';
import type {Result} from '../../domain/result';

export function makeSearchAddresses(repository: AddressSearchRepository | null) {
  return async (query: string): Promise<Result<AddressCandidate[], AddressSearchError>> => {
    if (!repository || query.trim().length < 4) return {ok: true, value: []};
    try { return {ok: true, value: await repository.search(query.trim().slice(0, 120))}; }
    catch { return {ok: false, error: {code: 'ADDRESS_SEARCH_UNAVAILABLE'}}; }
  };
}

export function makeResolveAddress(repository: AddressSearchRepository | null) {
  return async (id: string): Promise<Result<AddressSuggestion, AddressSearchError>> => {
    if (!repository) return {ok: false, error: {code: 'ADDRESS_SEARCH_UNAVAILABLE'}};
    if (!/^addy:[1-9]\d{0,14}$/.test(id)) return {ok: false, error: {code: 'ADDRESS_NOT_FOUND'}};
    try {
      const address = await repository.resolve(id);
      return address ? {ok: true, value: address} : {ok: false, error: {code: 'ADDRESS_NOT_FOUND'}};
    } catch { return {ok: false, error: {code: 'ADDRESS_SEARCH_UNAVAILABLE'}}; }
  };
}
