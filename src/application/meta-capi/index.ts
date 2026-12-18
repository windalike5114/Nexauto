import type {CapiContext, CapiDelivery, CapiEligibility, CapiEvent, CapiGateway, CapiRepository, CapiSendResult} from '../../domain/meta-capi';
import {capiEventIsFresh, capiRetryAt} from '../../domain/meta-capi';
import type {Result} from '../../domain/result';
export {makeOptionalConversion} from './optional';

type Dependencies = {repository: CapiRepository; gateway: CapiGateway; now: () => number};
export function makeMetaCapi(deps: Dependencies) {
  return {
    saveContext: (orderId: string, context: CapiContext | null, eligibility?: CapiEligibility) =>
      attempt(() => deps.repository.saveContext(orderId, context, eligibility)),
    context: (orderId: string) => attempt(() => deps.repository.context(orderId)),
    enqueue: (event: CapiEvent, orderId?: string) => attempt(async () => {
      if (!capiEventIsFresh(event.event_time, deps.now())) return false;
      await deps.repository.enqueue(event, orderId);
      return true;
    }),
    flush: () => attempt(async () => {
      const pending = await deps.repository.claim(20);
      const results = await Promise.all(pending.map(delivery => deliver(deps, delivery)));
      return {attempted: results.length, sent: results.filter(result => result.ok).length};
    }),
  };
}

async function deliver(deps: Dependencies, delivery: CapiDelivery) {
  let result: CapiSendResult;
  if (!capiEventIsFresh(delivery.event.event_time, deps.now())) {
    result = {ok: false, retryable: false, code: 'EVENT_EXPIRED'};
  } else {
    try {
      result = await deps.gateway.send(delivery.event);
    } catch {
      result = {ok: false, retryable: true, code: 'TRANSPORT_UNAVAILABLE'};
    }
  }
  const retryAt = result.ok || !result.retryable ? null : capiRetryAt(delivery.attempts, deps.now());
  await deps.repository.finish(delivery, result, retryAt);
  return result;
}

async function attempt<T>(action: () => Promise<T>): Promise<Result<T, 'CAPI_UNAVAILABLE'>> {
  try {
    return {ok: true, value: await action()};
  } catch {
    return {ok: false, error: 'CAPI_UNAVAILABLE'};
  }
}
