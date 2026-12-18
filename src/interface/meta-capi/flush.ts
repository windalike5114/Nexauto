import {privateJson} from '../http';
import type {Result} from '../../domain/result';

type FlushResult = Result<{attempted: number; sent: number}, 'CAPI_UNAVAILABLE'>;
export function makeCapiFlushGet(deps: {
  authorize: (header: string | null) => number;
  enabled: () => boolean;
  flush: () => Promise<FlushResult | undefined>;
}) {
  return async (request: Request) => {
    const authorization = deps.authorize(request.headers.get('authorization'));
    if (authorization !== 200) return privateJson({error: 'Unauthorized.'}, authorization);
    if (!deps.enabled()) return privateJson({enabled: false});
    try {
      const result = await deps.flush();
      return result?.ok ? privateJson(result.value) : privateJson({error: 'Conversion delivery unavailable.'}, 503);
    } catch {
      return privateJson({error: 'Conversion delivery unavailable.'}, 503);
    }
  };
}
