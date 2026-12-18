import {quoteShipping} from '@/src/domain/shipping';
import type { Result } from '@/src/domain/result';
import type { SavedCheckout, SavedDeliveryChange, SavedDeliveryError, SavedDeliveryRepository } from '@/src/domain/saved-checkout';

type Dependencies = {
  read(token: string): Promise<Result<SavedCheckout | null, 'SAVED_CHECKOUT_UNAVAILABLE'>>;
  repository: SavedDeliveryRepository;
  tokenHash(token: string): string;
};

export function makeSaveSavedDelivery(deps: Dependencies) {
  return async (token: string, change: SavedDeliveryChange): Promise<Result<SavedCheckout, SavedDeliveryError>> => {
    try {
      const current = await deps.read(token);
      if (!current.ok || !current.value) return { ok: false, error: 'SAVED_CHECKOUT_UNAVAILABLE' };
      const saved = current.value;
      if (saved.order.orderId !== change.orderId || saved.order.deliveryRevision !== change.revision) {
        return { ok: false, error: 'SAVED_CHECKOUT_CHANGED' };
      }
      const merchandise = saved.checkout.items.reduce((sum,item)=>sum+item.lineTotalMinor,0);
      if (saved.checkout.pricingVersion === '2026-12-shipping-v4'
        && quoteShipping(merchandise,saved.order.shippingAddress).amountMinor !== quoteShipping(merchandise,change.shippingAddress).amountMinor) {
        return {ok:false,error:'SAVED_SHIPPING_CHANGED'};
      }
      const outcome = await deps.repository.save(deps.tokenHash(token), change);
      if (outcome !== 'saved') return { ok: false, error: outcome === 'conflict' ? 'SAVED_CHECKOUT_CHANGED' : 'SAVED_CHECKOUT_UNAVAILABLE' };
      return { ok: true, value: { ...saved,
        order: { ...saved.order, shippingAddress: change.shippingAddress, deliveryRevision: change.revision + 1 } } };
    } catch {
      return { ok: false, error: 'SAVED_CHECKOUT_UNAVAILABLE' };
    }
  };
}
