import type {Result} from '../../domain/result';

export function makeOptionalConversion<T>(record: (input: T) => Promise<boolean>) {
  return async (input: T): Promise<Result<boolean, 'CAPI_UNAVAILABLE'>> => {
    try {
      return await record(input) ? {ok: true, value: true} : {ok: false, error: 'CAPI_UNAVAILABLE'};
    } catch {
      return {ok: false, error: 'CAPI_UNAVAILABLE'};
    }
  };
}
