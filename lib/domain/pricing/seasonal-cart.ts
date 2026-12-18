import type {CartItem} from '@/src/domain/storefront';
import {shippingZone, type ShippingDestination} from '@/src/domain/shipping';
import {cartLineId} from '@/src/domain/cart';
import {computeOrderPricing} from './engine';
import type {CouponBenefit} from './input';

export type CartPricingOptions = {
  welcomeRewardEligible?: boolean;
  couponDiscount?: number;
  coupon?: CouponBenefit;
  destination?: ShippingDestination;
};

export function seasonalCartTotals(items: CartItem[], options: CartPricingOptions = {}) {
  const calculated = computeOrderPricing({
    currency: 'nzd',
    items: items.map(item => ({
      lineId: cartLineId(item), productId: item.productId, variantId: item.variantId,
      sku: item.sku, name: item.name, category: item.category, quantity: item.qty,
      unitAmountMinor: Math.round(item.price * 100),
      regularUnitAmountMinor: Math.round((item.regularPrice ?? item.price) * 100),
      bundleEligible: item.bundleEligible ?? false, bundleCategory: item.bundleCategory,
      attributes: item.attributes,
    })),
    customer: {welcomeRewardEligible: options.welcomeRewardEligible ?? false},
    coupon: options.coupon ?? (options.couponDiscount ? {code: 'cart-estimate', label: 'Coupon', amountOffMinor: Math.round(options.couponDiscount * 100)} : undefined),
    shipping: {country: 'NZ', promotionalFreeShipping: true, standardShippingMinor: 900, address: shippingZone(options.destination) ? options.destination : undefined},
  });
  const result = calculated.result;
  const campaignDiscount = result.discounts.filter(line => typeof line.metadata.campaignId === 'string')
    .reduce((sum, line) => sum + line.amountMinor, 0) / 100;
  const externalDiscount = (result.welcomeRewardMinor + result.couponDiscountMinor) / 100;
  return {
    productsSubtotal: result.productSubtotalMinor / 100,
    subtotal: (result.productSubtotalMinor - result.discountTotalMinor) / 100 + externalDiscount,
    campaignDiscount, externalDiscount, bundleDiscount: result.bundleDiscountMinor / 100,
    welcomeDiscount: result.welcomeRewardMinor / 100, couponDiscount: result.couponDiscountMinor / 100,
    eligiblePairQuantity: 0, bundleLabel: '', bundleProgressMessage: '', bundleApplied: result.bundleDiscountMinor > 0,
    lineAmounts: calculated.lines.map(line => ({
      id: line.lineId ?? '', total: line.totalMinor / 100, reference: line.subtotalMinor / 100,
    })),
  };
}
