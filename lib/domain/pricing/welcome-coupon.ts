import { pricingRules } from './pricing.rules';

/** Apply after merchandise bundles, before other coupons; shipping is excluded. */
export function welcomeCouponDiscountMinor(subtotalAfterBundleMinor: number): number {
  return Math.round(Math.max(0, subtotalAfterBundleMinor) * pricingRules.welcomeReward.percentOff / 100);
}
