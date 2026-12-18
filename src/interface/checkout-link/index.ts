import { z } from 'zod';
import type { CheckoutLinkRequest, CheckoutLinkError } from '../../domain/checkout-link';

const applicationId = z.string().regex(/^ap_[a-f0-9]{20}$/);
const applicationIds = z.string().max(1200).transform(value => value.split(',')).pipe(z.array(applicationId).min(1).max(40))
  .refine(values => new Set(values).size === values.length);
const query = z.strictObject({
  sku: z.string().regex(/^WPFP\d{4}$/), qty: z.coerce.number().int().min(1).max(99).default(1),
  makeId: z.string().regex(/^mk_[a-f0-9]{20}$/), modelId: z.string().regex(/^md_[a-f0-9]{20}$/),
  year: z.coerce.number().int().min(1886).max(2100), applications: applicationIds,
});
export function parseCheckoutLink(input: unknown): CheckoutLinkRequest | null {
  const result = query.safeParse(input);
  if (!result.success) return null;
  const { applications, ...fields } = result.data;
  return { ...fields, applicationIds: applications };
}
export function checkoutLinkPath(request: CheckoutLinkRequest) {
  return `/checkout/link?${new URLSearchParams({ sku: request.sku, qty: String(request.qty), makeId: request.makeId,
    modelId: request.modelId, year: String(request.year), applications: request.applicationIds.join(',') })}`;
}
export function checkoutLinkErrorMessage(error: CheckoutLinkError) {
  if (error.code === 'VEHICLE_UNAVAILABLE') return 'The vehicle in this link is no longer available. Please select your vehicle again.';
  if (error.code === 'PRODUCT_UNAVAILABLE') return 'This product is currently unavailable in the requested quantity.';
  if (error.code === 'FITMENT_UNCONFIRMED') return 'We could not confirm this product fits the vehicle in your link. Please contact us.';
  return 'We could not open your checkout right now. Please try the link again.';
}
