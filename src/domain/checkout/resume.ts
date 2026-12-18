import type {CheckoutShippingAddress} from '@/lib/domain/checkout';

export type CheckoutResumeDetails = {
  email: string;
  billingAddress: CheckoutShippingAddress;
  shippingAddress: CheckoutShippingAddress;
  hasDifferentShippingAddress: boolean;
  deliveryNotes: string;
};
export type CheckoutResumeRecord = {
  createdAt: number;
  status: string;
  inventoryState: string;
  details: CheckoutResumeDetails;
};
export interface CheckoutResumeRepository {
  read(subjectHash: string, requestKey: string): Promise<CheckoutResumeRecord | null>;
}
export type CheckoutResumeError = 'CHECKOUT_RESUME_UNAVAILABLE' | 'CHECKOUT_RECOVERY_REQUIRED';
export function resumableCheckout(record: CheckoutResumeRecord, now: number) {
  return record.status === 'pending' && record.createdAt <= now && now - record.createdAt < 86400000;
}
export function differentCheckoutAddresses(billing: CheckoutShippingAddress, shipping: CheckoutShippingAddress) {
  const fields = ['recipientName','phone','line1','line2','suburb','city','region','postcode','country'] satisfies (keyof CheckoutShippingAddress)[];
  return fields.some(field => (billing[field] ?? '') !== (shipping[field] ?? ''));
}
