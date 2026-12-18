import {QuotaStorageError, type QuotaFailureDetails, type QuotaStore, type QuotaInput, type QuotaDecision} from '../../domain/quota';
import type { Result } from '../../domain/result';

export function makeConsumeQuota(store: QuotaStore) {
  return async (input: QuotaInput): Promise<Result<QuotaDecision, 'SHARED_STORAGE_UNAVAILABLE'> & {diagnostic?: QuotaFailureDetails}> => {
    try {
      return { ok: true, value: await store.consume(input) };
    } catch (error) {
      return {ok: false, error: 'SHARED_STORAGE_UNAVAILABLE',
        ...(error instanceof QuotaStorageError ? {diagnostic: error.details} : {})};
    }
  };
}
