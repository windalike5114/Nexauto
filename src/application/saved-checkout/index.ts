import type { FollowupCandidate, FollowupCheckout } from '@/src/domain/checkout-followup';
import type { SavedCheckout, SavedCheckoutRepository } from '@/src/domain/saved-checkout';
import type { Result } from '@/src/domain/result';
export { makeSaveSavedDelivery } from './save-delivery';

type Dependencies = {
  repository: SavedCheckoutRepository;
  tokenHash(token: string): string;
  readCheckout(candidate: FollowupCandidate): Promise<FollowupCheckout | null>;
  now(): number;
};

export function makeReadSavedCheckout(deps: Dependencies) {
  return async (token: string): Promise<Result<SavedCheckout | null, 'SAVED_CHECKOUT_UNAVAILABLE'>> => {
    try {
      const now = deps.now();
      const order = await deps.repository.find(deps.tokenHash(token), now);
      if (!order) return { ok: true, value: null };
      const checkout = await deps.readCheckout(order);
      if (!checkout || checkout.expiresAt <= now + 60_000) return { ok: true, value: null };
      return { ok: true, value: { order, checkout } };
    } catch {
      return { ok: false, error: 'SAVED_CHECKOUT_UNAVAILABLE' };
    }
  };
}
