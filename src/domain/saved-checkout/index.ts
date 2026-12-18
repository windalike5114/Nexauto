import type { CheckoutShippingAddress } from '@/lib/domain/checkout';
import type { FollowupCandidate, FollowupCheckout } from '../checkout-followup';

export type SavedCheckoutOrder = FollowupCandidate & { email: string; shippingAddress: CheckoutShippingAddress; deliveryRevision: number };
export type SavedCheckout = { order: SavedCheckoutOrder; checkout: FollowupCheckout };
export interface SavedCheckoutRepository {
  find(tokenHash: string, now: number): Promise<SavedCheckoutOrder | null>;
}
export type SavedDeliveryChange = { orderId: string; revision: number; shippingAddress: CheckoutShippingAddress };
export type SavedDeliveryError = 'SAVED_CHECKOUT_UNAVAILABLE' | 'SAVED_CHECKOUT_CHANGED' | 'SAVED_SHIPPING_CHANGED';
export interface SavedDeliveryRepository {
  save(tokenHash: string, change: SavedDeliveryChange): Promise<'saved' | 'conflict' | 'unavailable'>;
}
