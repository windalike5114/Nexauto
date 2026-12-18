import {activeCheckoutProgress, type CheckoutProgressRepository, type CheckoutProgressSave,
  type CheckoutProgressError} from '../../domain/checkout-progress';
import type {Result} from '../../domain/result';

async function attempt<T>(operation: () => Promise<T>): Promise<Result<T, CheckoutProgressError>> {
  try {
    return {ok: true, value: await operation()};
  } catch {
    return {ok: false, error: 'unavailable'};
  }
}

export function makeCheckoutProgress(repository: CheckoutProgressRepository, now: () => number) {
  return {
    read: (subject: string) => attempt(async () => activeCheckoutProgress(await repository.read(subject), now())),
    save: async (subject: string, input: CheckoutProgressSave) => {
      const result = await attempt(() => repository.save(subject, input));
      if (!result.ok) return result;
      return result.value ? {ok: true, value: result.value} satisfies Result<unknown, never>
        : {ok: false, error: 'conflict'} satisfies Result<never, CheckoutProgressError>;
    },
    submitted: (subject: string, revision: number, orderId: string) =>
      attempt(() => repository.submitted(subject, revision, orderId)),
  };
}

export function makeReadUnfinishedCheckouts(repository: CheckoutProgressRepository, authorize: () => Promise<{ok: boolean}>) {
  return async () => {
    const access = await attempt(authorize);
    if (!access.ok) return access;
    if (!access.value.ok) return {ok: false, error: 'forbidden'} satisfies Result<never, CheckoutProgressError>;
    return attempt(() => repository.unfinished());
  };
}
