import type {CheckoutShippingAddress} from '@/lib/domain/checkout';

export type CheckoutProgressReference = {productId: string; variantId: string; category: string; lineId?: string; vehicleSelection?: string};
export type CheckoutProgressItem = {sku: string; name: string; qty: number; reference?: CheckoutProgressReference};
export type CheckoutProgressDelivery = {
  billingAddress: CheckoutShippingAddress;
  shippingAddress: CheckoutShippingAddress;
  hasDifferentShippingAddress: boolean;
};
export type CheckoutProgressInput = {
  email: string;
  items: CheckoutProgressItem[];
  delivery: CheckoutProgressDelivery | null;
};
export type CheckoutProgress = CheckoutProgressInput & {
  revision: number;
  updatedAt: string;
  expiresAt: string;
  orderId: string | null;
};
export type CheckoutProgressSave = CheckoutProgressInput & {revision: number};
export type CheckoutProgressError = 'unavailable' | 'conflict' | 'forbidden';
export interface CheckoutProgressRepository {
  read(subject: string): Promise<CheckoutProgress | null>;
  save(subject: string, input: CheckoutProgressSave): Promise<CheckoutProgress | null>;
  submitted(subject: string, revision: number, orderId: string): Promise<void>;
  unfinished(): Promise<CheckoutProgress[]>;
}

export function activeCheckoutProgress(progress: CheckoutProgress | null, now: number) {
  return progress && !progress.orderId && Date.parse(progress.expiresAt) > now ? progress : null;
}
